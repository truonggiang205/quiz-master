import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import {
  SubmissionEntity,
  QuizEntity,
  QuestionEntity,
  StudentAnswer,
  UserEntity,
  QuizAttemptEntity,
  AttemptQuestionSnapshot,
  AttemptQuizSnapshot,
} from '../../entities/index.js';
import { SubmitQuizDto } from './dto/submit-quiz.dto.js';
import { UploadService } from '../upload/upload.service.js';
import { EssayRubricEntity } from '../grading/entities/essay-rubric.entity.js';
import { gradeAnswer, getEssayKey, hasDraftWork, normalizeDraft, summarizeAnswers } from './grading/answer-grader.js';
import { canShuffleOptions, seededShuffle } from './grading/attempt-shuffle.js';
import { createId } from '../../common/utils/id.util.js';
import { isAnswerReleased, sanitizeStudentAnswerData } from '../../common/utils/submission-visibility.util.js';

/** How long after the deadline a client's own submission is still accepted. */
const SUBMIT_GRACE_MS = 60_000;
/** The sweep waits longer than the grace period so it never races a client that is still uploading. */
const SWEEP_DELAY_MS = 2 * SUBMIT_GRACE_MS;
const SWEEP_INTERVAL_MS = 60_000;

type SubmittingStudent = { id: string; name: string; email: string; avatar?: string | null };

@Injectable()
export class SubmissionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubmissionsService.name);
  private sweepTimer?: NodeJS.Timeout;
  private sweeping = false;

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    // The first run also recovers papers that older versions expired without grading.
    void this.collectOverdueAttempts(true);
    this.sweepTimer = setInterval(() => void this.collectOverdueAttempts(), SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.sweepTimer);
  }

  private maskAnswerForStudent(answer: StudentAnswer): any {
    return sanitizeStudentAnswerData(answer);
  }

  private isAnswerReleased(quiz?: QuizEntity | null): boolean {
    return isAnswerReleased(quiz?.answerReleaseAt);
  }

  private async assertStudentCanAttempt(quiz: QuizEntity, studentId: string) {
    if (quiz.status !== 'PUBLISHED') throw new BadRequestException('Bài kiểm tra này hiện không khả dụng để làm');
    const now = new Date();
    if (quiz.startTime && new Date(quiz.startTime) > now) throw new BadRequestException('Chưa đến thời gian bắt đầu làm bài kiểm tra');
    if (quiz.endTime && new Date(quiz.endTime) < now) throw new BadRequestException('Bài kiểm tra này đã kết thúc thời gian nộp bài');
    const student = await this.userRepo.findOne({ where: { id: studentId }, relations: { classes: true } });
    const inClass = Boolean(quiz.classId && student?.classes?.some(cls => cls.id === quiz.classId));
    const assigned = Boolean(quiz.assignedStudentIds?.includes(studentId));
    if (!inClass && !assigned) throw new ForbiddenException('Bạn không được giao bài kiểm tra này');
  }

  private snapshotQuestions(questions: QuestionEntity[]): AttemptQuestionSnapshot[] {
    return questions.map(question => ({
      id: question.id, content: question.content, imageUrl: question.imageUrl, type: question.type,
      options: JSON.parse(JSON.stringify(question.options || [])), essayRubric: question.essayRubric ? JSON.parse(JSON.stringify(question.essayRubric)) : null,
      points: Number(question.points) || 0, score: Number(question.score) || 0, explanation: question.explanation || '', order: question.order,
    }));
  }

  /** Shuffling only affects what the student sees; snapshots keep the teacher's order. */
  private publicQuestions(snapshot: AttemptQuizSnapshot, attemptId: string) {
    const questions = snapshot.shuffleQuestions ? seededShuffle(snapshot.questions, attemptId) : snapshot.questions;
    return questions.map(({ options, essayRubric: _rubric, explanation: _explanation, ...question }, index) => {
      const visible = snapshot.shuffleAnswers && canShuffleOptions({ type: question.type, options })
        ? seededShuffle(options, `${attemptId}:${question.id}`) : options;
      return { ...question, order: index + 1, options: visible.map(({ isCorrect: _correct, ...option }) => option) };
    });
  }

  private requiresManualEssayGrading(questions: AttemptQuestionSnapshot[]): boolean {
    return questions.some(question => {
      if (question.type !== 'ESSAY') return false;
      const acceptedAnswers = question.essayRubric?.acceptedAnswers || [];
      const criteria = question.essayRubric?.criteria || [];
      const hasAcceptedAnswer = acceptedAnswers.some((answer: unknown) => typeof answer === 'string' && answer.trim().length > 0);
      const hasKeywordCriterion = criteria.some((criterion: any) =>
        Array.isArray(criterion?.keywords) && criterion.keywords.some((keyword: unknown) => typeof keyword === 'string' && keyword.trim().length > 0),
      );
      return !hasAcceptedAnswer && !hasKeywordCriterion;
    });
  }

  private createAttemptSnapshot(quiz: QuizEntity, questions: QuestionEntity[]): AttemptQuizSnapshot {
    const snapshotQuestions = this.snapshotQuestions(questions);
    const requiresManualEssayGrading = this.requiresManualEssayGrading(snapshotQuestions);
    return {
      version: 1, quizId: quiz.id, quizTitle: quiz.title, durationMinutes: quiz.durationMinutes,
      totalPoints: quiz.totalPoints, answerReleaseAt: requiresManualEssayGrading ? null : quiz.answerReleaseAt,
      showScoreImmediately: quiz.showScoreImmediately,
      // Manual essays remain locked until every essay is graded. Preserve the
      // teacher's post-grading visibility choice in the immutable snapshot.
      showCorrectAnswers: quiz.showCorrectAnswers,
      showExplanation: quiz.showExplanation,
      requiresManualEssayGrading, questions: snapshotQuestions,
      shuffleQuestions: quiz.shuffleQuestions, shuffleAnswers: quiz.shuffleAnswers,
    };
  }

  private getAttemptSnapshot(attempt: QuizAttemptEntity, quiz: QuizEntity): AttemptQuizSnapshot {
    if (attempt.quizSnapshot) {
      const requiresManualEssayGrading = attempt.quizSnapshot.requiresManualEssayGrading
        ?? this.requiresManualEssayGrading(attempt.quizSnapshot.questions || []);
      return {
        ...attempt.quizSnapshot,
        requiresManualEssayGrading,
        // Question content, answers, scores and duration must stay immutable
        // once an attempt starts. Visibility, however, is a teacher-controlled
        // publishing policy and must reflect the current quiz configuration.
        answerReleaseAt: requiresManualEssayGrading ? null : quiz.answerReleaseAt,
        showScoreImmediately: quiz.showScoreImmediately,
        showCorrectAnswers: quiz.showCorrectAnswers,
        showExplanation: quiz.showExplanation,
      };
    }
    const requiresManualEssayGrading = this.requiresManualEssayGrading(attempt.questionSnapshot || []);
    return {
      version: 1, quizId: quiz.id, quizTitle: quiz.title, durationMinutes: quiz.durationMinutes,
      totalPoints: quiz.totalPoints,
      answerReleaseAt: requiresManualEssayGrading ? null : quiz.answerReleaseAt,
      showScoreImmediately: quiz.showScoreImmediately,
      showCorrectAnswers: quiz.showCorrectAnswers,
      showExplanation: quiz.showExplanation,
      requiresManualEssayGrading,
      questions: attempt.questionSnapshot || [],
    };
  }

  private getSubmissionVisibility(
    snapshot: AttemptQuizSnapshot | undefined,
    quiz: QuizEntity | null | undefined,
    submission: SubmissionEntity,
    isTeacher: boolean,
  ) {
    const isFullyGraded = !submission.answers.some(answer =>
      answer.questionType === 'ESSAY' && answer.isCorrect === undefined,
    );
    const requiresManualEssayGrading = snapshot?.requiresManualEssayGrading
      ?? (!isFullyGraded && submission.answers.some(answer => answer.questionType === 'ESSAY'));
    const answerReleaseAt = requiresManualEssayGrading
      ? null
      : (snapshot?.answerReleaseAt ?? quiz?.answerReleaseAt ?? null);
    const answerReleased = requiresManualEssayGrading
      ? isFullyGraded
      : isAnswerReleased(answerReleaseAt);
    const showScoreImmediately = snapshot?.showScoreImmediately ?? quiz?.showScoreImmediately ?? true;
    const showCorrectAnswers = snapshot?.showCorrectAnswers ?? quiz?.showCorrectAnswers ?? true;
    const showExplanation = snapshot?.showExplanation ?? quiz?.showExplanation ?? true;

    return {
      isFullyGraded,
      answerReleaseAt,
      answerReleased,
      canViewScore: isTeacher || (isFullyGraded && (showScoreImmediately || answerReleased)),
      canViewAnswers: isTeacher || (answerReleased && showCorrectAnswers),
      canViewExplanation: isTeacher || (answerReleased && showExplanation),
    };
  }

  private publicAttempt(attempt: QuizAttemptEntity, quiz: QuizEntity) {
    const snapshot = this.getAttemptSnapshot(attempt, quiz);
    return {
      quizId: snapshot.quizId, quizTitle: snapshot.quizTitle, durationMinutes: snapshot.durationMinutes,
      totalPoints: snapshot.totalPoints,
      answerReleaseAt: snapshot.requiresManualEssayGrading ? null : snapshot.answerReleaseAt,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt, serverNow: new Date().toISOString(),
      attemptId: attempt.id, totalQuestions: snapshot.questions.length,
      questions: this.publicQuestions(snapshot, attempt.id), draftAnswers: attempt.draftAnswers || [],
    };
  }
  constructor(
    @InjectRepository(SubmissionEntity)
    private readonly submissionRepo: Repository<SubmissionEntity>,
    @InjectRepository(QuizEntity)
    private readonly quizRepo: Repository<QuizEntity>,
    @InjectRepository(QuestionEntity)
    private readonly questionRepo: Repository<QuestionEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(QuizAttemptEntity)
    private readonly attemptRepo: Repository<QuizAttemptEntity>,
    @InjectRepository(EssayRubricEntity)
    private readonly rubricRepo: Repository<EssayRubricEntity>,
    private readonly uploadService: UploadService,
  ) {}

  private getSubmissionFolder(quiz: QuizEntity): string {
    const rootDir = quiz.mode === 'PRACTICE' ? 'on-tap' : 'bai-thi';
    const subjectDir = (quiz.subject || 'khac').trim().toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_');
    const titleDir = quiz.title.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return `quiz-master/${rootDir}/${subjectDir}/${titleDir}/bai-tap`;
  }

  async startQuiz(quizId: string, student: { id: string; name: string }, retriedAfterDeadlock = false): Promise<Record<string, unknown>> {
    const quiz = await this.quizRepo.findOneBy({ id: quizId });
    if (!quiz) {
      throw new NotFoundException('Không tìm thấy bài kiểm tra');
    }

    // A paper whose time ran out while the student was away is collected first,
    // so they land on its result instead of silently burning another attempt.
    const overdue = await this.attemptRepo.findOne({ where: { quizId, studentId: student.id, status: 'IN_PROGRESS' as any } });
    if (overdue && new Date(overdue.expiresAt) <= new Date()) {
      const collected = await this.collectAttempt(overdue, quiz);
      if (collected) return { quizId, attemptId: overdue.id, collectedSubmissionId: collected.id };
    }

    await this.assertStudentCanAttempt(quiz, student.id);
    try {
      return await this.attemptRepo.manager.transaction(async manager => {
      const attemptRepo = manager.getRepository(QuizAttemptEntity);
      const now = new Date();
      const active = await attemptRepo.createQueryBuilder('attempt').setLock('pessimistic_write')
        .where('attempt.quizId = :quizId AND attempt.studentId = :studentId AND attempt.status = :status', { quizId, studentId: student.id, status: 'IN_PROGRESS' }).getOne();
      if (active && new Date(active.expiresAt) > now) {
        return { ...this.publicAttempt(active, quiz), studentId: student.id, studentName: student.name };
      }
      // Expired in the instant since the check above; the next call collects it.
      if (active) throw new BadRequestException('Đã hết thời gian làm bài');
      const attempts = await attemptRepo.count({ where: { quizId, studentId: student.id } });
      if (attempts >= (quiz.totalAttempts || 1)) throw new BadRequestException('Bạn đã hết số lần làm bài cho phép');
      const questions = await manager.getRepository(QuestionEntity).find({ where: { quizId }, order: { order: 'ASC' } });
      const quizSnapshot = this.createAttemptSnapshot(quiz, questions);
      const expiresAt = new Date(Math.min(now.getTime() + quizSnapshot.durationMinutes * 60_000, quiz.endTime ? new Date(quiz.endTime).getTime() : Number.MAX_SAFE_INTEGER));
      const attempt = attemptRepo.create({ id: createId('attempt'), quizId, studentId: student.id,
        attemptNumber: attempts + 1, status: 'IN_PROGRESS', questionSnapshot: quizSnapshot.questions, quizSnapshot, draftAnswers: [], startedAt: now.toISOString(), expiresAt: expiresAt.toISOString() });
      await attemptRepo.save(attempt);
      return { ...this.publicAttempt(attempt, quiz), studentId: student.id, studentName: student.name };
      });
    } catch (error: any) {
      // The unique attempt number constraint is the final database backstop for
      // concurrent starts. MySQL wraps duplicate/deadlock errors in
      // QueryFailedError.driverError, so normalize both forms and resume the
      // winning active attempt instead of leaking a 500 to the student.
      const databaseErrorCode = error?.code || error?.driverError?.code;
      if (databaseErrorCode === 'ER_DUP_ENTRY' || databaseErrorCode === 'ER_LOCK_DEADLOCK') {
        const active = await this.attemptRepo.findOne({ where: { quizId, studentId: student.id, status: 'IN_PROGRESS' as any }, order: { createdAt: 'DESC' } });
        if (active && new Date(active.expiresAt) > new Date()) {
          return { ...this.publicAttempt(active, quiz), studentId: student.id, studentName: student.name };
        }
        // A deadlock victim can be released before the winning transaction has
        // committed. Retry once without delay so the next read sees that row.
        if (databaseErrorCode === 'ER_LOCK_DEADLOCK' && !retriedAfterDeadlock) {
          return this.startQuiz(quizId, student, true);
        }
      }
      throw error;
    }
  }

  async getAttempt(quizId: string, attemptId: string, studentId: string) {
    const [quiz, attempt] = await Promise.all([
      this.quizRepo.findOneBy({ id: quizId }),
      this.attemptRepo.findOneBy({ id: attemptId, quizId, studentId }),
    ]);
    if (!quiz || !attempt) throw new ForbiddenException('Attempt không hợp lệ');
    if (attempt.status !== 'IN_PROGRESS') throw new BadRequestException('Attempt này không còn khả dụng');
    if (new Date(attempt.expiresAt) < new Date()) throw new BadRequestException('Đã hết thời gian làm bài');
    return this.publicAttempt(attempt, quiz);
  }

  async saveAttemptAnswers(quizId: string, attemptId: string, studentId: string, answers: any[]) {
    return this.attemptRepo.manager.transaction(async manager => {
      const repo = manager.getRepository(QuizAttemptEntity);
      const attempt = await repo.createQueryBuilder('attempt').setLock('pessimistic_write')
        .where('attempt.id = :attemptId AND attempt.quizId = :quizId AND attempt.studentId = :studentId', { attemptId, quizId, studentId })
        .getOne();
      if (!attempt) throw new ForbiddenException('Attempt không hợp lệ');
      // An overdue attempt stays IN_PROGRESS here: collecting it grades the draft.
      if (attempt.status !== 'IN_PROGRESS' || new Date(attempt.expiresAt) < new Date()) {
        throw new BadRequestException('Attempt này không còn khả dụng');
      }
      const snapshot = attempt.quizSnapshot?.questions || attempt.questionSnapshot;
      const questionIds = new Set(snapshot.map(question => question.id));
      if (!Array.isArray(answers) || answers.some(answer => !answer || !questionIds.has(answer.questionId))) {
        throw new BadRequestException('Dữ liệu bài làm không hợp lệ');
      }
      attempt.draftAnswers = JSON.parse(JSON.stringify(answers));
      await repo.save(attempt);
      return { attemptId: attempt.id, answers: attempt.draftAnswers };
    });
  }

  async submitQuiz(
    quizId: string,
    dto: SubmitQuizDto,
    student: SubmittingStudent,
  ) {
    const quiz = await this.quizRepo.findOneBy({ id: quizId });
    if (!quiz) {
      throw new NotFoundException('Không tìm thấy bài kiểm tra');
    }

    const attempt = await this.attemptRepo.findOneBy({ id: dto.attemptId, quizId, studentId: student.id });
    if (!attempt) throw new ForbiddenException('Attempt không hợp lệ');
    // Retrying after a lost response returns the stored result instead of an error.
    if (attempt.submissionId) {
      const existing = await this.submissionRepo.findOneBy({ id: attempt.submissionId });
      if (existing) return this.presentSubmission(existing, attempt, quiz);
    }
    if (attempt.status === 'SUBMITTED') throw new BadRequestException('Attempt này đã được nộp hoặc không còn hiệu lực');

    // Too late to trust the client's answers: grade what the server had saved
    // before the deadline rather than losing the paper.
    if (Date.now() > new Date(attempt.expiresAt).getTime() + SUBMIT_GRACE_MS) {
      return this.presentSubmission(await this.gradeDraft(attempt, quiz, student), attempt, quiz);
    }

    const { questions } = this.getAttemptSnapshot(attempt, quiz);
    const statementResponses = (dto.answers || []).filter(answer => answer.statementAnswers !== undefined);
    if (statementResponses.some(answer => !questions.some(question => question.id === answer.questionId && question.type === 'MULTIPLE_TRUE_FALSE') ||
        dto.answers.filter(item => item.questionId === answer.questionId).length !== 1) ||
        new Set(statementResponses.map(answer => answer.questionId)).size !== statementResponses.length) {
      throw new BadRequestException('Câu hỏi nhận định không hợp lệ hoặc bị trùng');
    }

    const saved = await this.gradeAndStore(attempt, quiz, student, dto.answers || [], {
      status: 'SUBMITTED', submittedAt: new Date().toISOString(), timeUsedSeconds: dto.timeUsedSeconds || 0,
    });
    return this.presentSubmission(saved, attempt, quiz);
  }

  private gradeDraft(attempt: QuizAttemptEntity, quiz: QuizEntity, student: SubmittingStudent) {
    const answers = normalizeDraft(attempt.draftAnswers, this.getAttemptSnapshot(attempt, quiz).questions);
    return this.gradeAndStore(attempt, quiz, student, answers, {
      status: 'EXPIRED',
      submittedAt: attempt.expiresAt,
      timeUsedSeconds: Math.max(0, Math.round((new Date(attempt.expiresAt).getTime() - new Date(attempt.startedAt).getTime()) / 1000)) || 0,
    });
  }

  /** Grades an overdue attempt from its draft. Returns null when the student left it blank. */
  private async collectAttempt(attempt: QuizAttemptEntity, quiz: QuizEntity): Promise<SubmissionEntity | null> {
    const student = hasDraftWork(attempt.draftAnswers) ? await this.userRepo.findOneBy({ id: attempt.studentId }) : null;
    if (!student) {
      await this.attemptRepo.update({ id: attempt.id, status: 'IN_PROGRESS' as any }, { status: 'EXPIRED' });
      return null;
    }
    return this.gradeDraft(attempt, quiz, student);
  }

  /**
   * Collects papers of students who never came back after their time ran out.
   * Safe to run on several instances: gradeAndStore locks the attempt.
   */
  async collectOverdueAttempts(includeExpired = false): Promise<number> {
    if (this.sweeping) return 0;
    this.sweeping = true;
    let collected = 0;
    try {
      const cutoff = new Date(Date.now() - SWEEP_DELAY_MS).toISOString();
      for (let lastId = ''; ;) {
        const batch = await this.attemptRepo.createQueryBuilder('attempt')
          .where('attempt.id > :lastId AND attempt.submissionId IS NULL AND attempt.expiresAt < :cutoff', { lastId, cutoff })
          .andWhere(new Brackets(where => {
            where.where('attempt.status = :open', { open: 'IN_PROGRESS' });
            if (includeExpired) where.orWhere('attempt.status = :expired', { expired: 'EXPIRED' });
          }))
          .orderBy('attempt.id', 'ASC').take(50).getMany();
        if (!batch.length) break;
        lastId = batch[batch.length - 1].id;
        for (const attempt of batch) {
          try {
            const quiz = await this.quizRepo.findOneBy({ id: attempt.quizId });
            if (quiz && await this.collectAttempt(attempt, quiz)) collected++;
          } catch (error) {
            this.logger.error(`Không thu được bài của lượt làm ${attempt.id}`, error instanceof Error ? error.stack : String(error));
          }
        }
      }
      if (collected) this.logger.log(`Đã tự động thu ${collected} bài hết giờ`);
    } catch (error) {
      this.logger.error('Lỗi khi quét bài hết giờ', error instanceof Error ? error.stack : String(error));
    } finally {
      this.sweeping = false;
    }
    return collected;
  }

  private async uploadEssayImages(essayImageUrl: string, quiz: QuizEntity): Promise<string> {
    const urls: string[] = [];
    for (const url of essayImageUrl.split('|||')) {
      if (!url.startsWith('data:image/')) {
        urls.push(url);
        continue;
      }
      try {
        const uploaded = await this.uploadService.uploadBase64(url, this.getSubmissionFolder(quiz));
        urls.push(uploaded.secure_url || uploaded.url);
      } catch (error) {
        console.error('Lỗi khi tải ảnh tự luận lên Cloudinary:', error);
        urls.push(url); // Keep the image inline rather than losing the student's work.
      }
    }
    return urls.join('|||');
  }

  /** Older questions keep their rubric only in essay_rubrics. */
  private async resolveEssayRubric(questionId: string, essayRubric: any) {
    if (essayRubric) return essayRubric;
    try {
      const stored = await this.rubricRepo.findOneBy({ questionId });
      return stored ? { acceptedAnswers: stored.acceptedAnswers || [], criteria: stored.criteria || [], totalScore: stored.totalScore } : null;
    } catch {
      return null;
    }
  }

  private async gradeAndStore(
    attempt: QuizAttemptEntity,
    quiz: QuizEntity,
    student: SubmittingStudent,
    responses: SubmitQuizDto['answers'],
    outcome: { status: 'SUBMITTED' | 'EXPIRED'; submittedAt: string; timeUsedSeconds: number },
  ): Promise<SubmissionEntity> {
    const snapshot = this.getAttemptSnapshot(attempt, quiz);
    const answers: StudentAnswer[] = [];
    for (const question of snapshot.questions) {
      const response = responses.find(answer => answer.questionId === question.id);
      const isEssay = question.type === 'ESSAY';
      const essayRubric = isEssay ? await this.resolveEssayRubric(question.id, question.essayRubric) : question.essayRubric;
      const essayImageUrl = isEssay && response?.essayImageUrl
        ? await this.uploadEssayImages(response.essayImageUrl, quiz) : response?.essayImageUrl;
      answers.push({
        questionId: question.id,
        ...(isEssay ? { essayImageUrl, essayText: response?.essayText }
          : question.type === 'MULTIPLE_TRUE_FALSE' ? {} : { selectedOptionIds: response?.selectedOptionIds || [] }),
        ...gradeAnswer({ ...question, essayRubric }, response || {}),
        questionType: question.type, questionContent: question.content, questionImageUrl: question.imageUrl,
        questionPoints: question.points, questionMaxScore: question.points, questionOptions: question.options,
        questionExplanation: question.explanation, questionEssayRubric: question.essayRubric,
      });
    }

    const maxScore = snapshot.totalPoints || snapshot.questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0) || 1000;
    const submission = this.submissionRepo.create({
      id: createId('sub'),
      quizId: quiz.id,
      quizTitle: snapshot.quizTitle,
      studentId: student.id,
      studentName: student.name,
      studentEmail: student.email,
      studentAvatar: student.avatar || null,
      maxScore,
      ...summarizeAnswers(answers, maxScore),
      timeUsedSeconds: outcome.timeUsedSeconds,
      answers,
      submittedAt: outcome.submittedAt,
    });

    return this.submissionRepo.manager.transaction(async manager => {
      const attempts = manager.getRepository(QuizAttemptEntity);
      const submissions = manager.getRepository(SubmissionEntity);
      const locked = await attempts.createQueryBuilder('attempt').setLock('pessimistic_write')
        .where('attempt.id = :id', { id: attempt.id }).getOne();
      if (!locked || locked.studentId !== student.id) throw new BadRequestException('Attempt này không còn hiệu lực');
      // A concurrent request or the sweep got here first: one attempt, one submission.
      if (locked.submissionId) return submissions.findOneByOrFail({ id: locked.submissionId });
      if (locked.status === 'SUBMITTED') throw new BadRequestException('Attempt này đã được nộp hoặc không còn hiệu lực');
      const result = await submissions.save(submission);
      locked.status = outcome.status;
      locked.submittedAt = result.submittedAt;
      locked.submissionId = result.id;
      await attempts.save(locked);
      return result;
    });
  }

  private presentSubmission(saved: SubmissionEntity, attempt: QuizAttemptEntity, quiz: QuizEntity) {
    const visibility = this.getSubmissionVisibility(this.getAttemptSnapshot(attempt, quiz), quiz, saved, false);
    // Tells the student that the saved draft was graded, not a manual submission.
    const collectedAfterDeadline = saved.submittedAt === attempt.expiresAt;
    const result = {
      ...saved,
      ...(visibility.canViewScore ? {} : {
        score: undefined, maxScore: undefined, percentage: undefined,
        correctCount: undefined, wrongCount: undefined, unansweredCount: undefined,
      }),
      canViewScore: visibility.canViewScore,
      collectedAfterDeadline,
    };
    if (!visibility.canViewAnswers) return { ...result, answers: saved.answers.map(answer => this.maskAnswerForStudent(answer)) };
    if (!visibility.canViewExplanation) {
      return { ...result, answers: saved.answers.map(({ questionExplanation: _explanation, ...answer }) => answer) };
    }
    return result;
  }

  async getSubmissionById(id: string, userRole?: string, userId?: string) {
    const sub = await this.submissionRepo.findOneBy({ id });
    if (!sub) {
      throw new NotFoundException('Không tìm thấy bài nộp');
    }

    const quiz = await this.quizRepo.findOneBy({ id: sub.quizId });
    if (userRole === 'TEACHER' && quiz?.teacherId !== userId) {
      throw new ForbiddenException('Bạn không có quyền xem bài nộp này');
    }
    if (userRole !== 'TEACHER' && userRole !== 'ADMIN' && sub.studentId !== userId) {
      throw new ForbiddenException('Bạn không có quyền xem bài nộp này');
    }

    const isTeacher = userRole === 'TEACHER' || userRole === 'ADMIN';
    const attempt = await this.attemptRepo.findOneBy({ submissionId: sub.id });
    const snapshot = attempt && quiz ? this.getAttemptSnapshot(attempt, quiz) : undefined;
    const visibility = this.getSubmissionVisibility(snapshot, quiz, sub, isTeacher);
    const studentVisibleAnswers = !visibility.canViewAnswers
      ? sub.answers.map(answer => this.maskAnswerForStudent(answer))
      : !visibility.canViewExplanation
        ? sub.answers.map(({ questionExplanation: _explanation, ...answer }) => answer)
        : sub.answers;

    const detailedAnswers = sub.answers.map((ans) => {
      // New submissions carry a full immutable question snapshot.  Old rows keep
      // their legacy fallback without changing their stored answers.
      const q = ans.questionContent ? {
        content: ans.questionContent, imageUrl: ans.questionImageUrl, type: ans.questionType,
        points: ans.questionPoints, options: ans.questionOptions || [], explanation: ans.questionExplanation, essayRubric: ans.questionEssayRubric,
      } : undefined;
      if (!q) return visibility.canViewAnswers ? ans : this.maskAnswerForStudent(ans);

      return {
        ...(visibility.canViewAnswers ? ans : this.maskAnswerForStudent(ans)),
        questionContent: q.content,
        questionImageUrl: q.imageUrl,
        questionType: q.type,
        score: Number(q.points) || 0,
        options: (q.options || []).map((opt) => ({
          id: opt.id,
          text: opt.text,
          isCorrect: visibility.canViewAnswers ? opt.isCorrect : undefined,
        })),
        explanation: visibility.canViewExplanation ? q.explanation : undefined,
        essayRubric: visibility.canViewAnswers ? q.essayRubric : undefined,
      };
    });

    return {
      ...sub,
      ...(visibility.canViewScore ? {} : {
        score: undefined, maxScore: undefined, percentage: undefined,
        correctCount: undefined, wrongCount: undefined, unansweredCount: undefined,
      }),
      answers: studentVisibleAnswers,
      quiz,
      detailedAnswers,
      isAnswerReleased: visibility.answerReleased,
      canViewScore: visibility.canViewScore,
      canViewCorrectAnswers: visibility.canViewAnswers,
      canViewExplanation: visibility.canViewExplanation,
      answerReleaseAt: visibility.answerReleaseAt,
      isFullyGraded: visibility.isFullyGraded,
    };
  }

  async getQuizResults(quizId: string, userRole?: string, userId?: string) {
    const quiz = await this.quizRepo.findOneBy({ id: quizId });
    if (!quiz) {
      throw new NotFoundException('Không tìm thấy bài kiểm tra');
    }
    if (userRole === 'TEACHER' && quiz.teacherId !== userId) throw new ForbiddenException('Bạn không có quyền xem kết quả bài kiểm tra này');

    const submissions = await this.submissionRepo.find({
      where: { quizId },
      order: { createdAt: 'DESC' },
    });

    let unsubmittedStudents: any[] = [];
    if (quiz.teacherId) {
      const teacher = await this.userRepo.findOne({
        where: { id: quiz.teacherId },
        relations: { students: { classes: true } },
      });
      if (teacher && teacher.students) {
        // Chỉ lấy những học sinh được giao bài thi
        const assignedStudents = teacher.students.filter(stu => {
          if (quiz.assignedStudentIds && quiz.assignedStudentIds.length > 0) {
            return quiz.assignedStudentIds.includes(stu.id);
          }
          if (quiz.classId) {
            return stu.classes?.some(c => c.id === quiz.classId);
          }
          return true; // Dành cho tất cả
        });

        unsubmittedStudents = assignedStudents.filter(
          (stu) => !submissions.some((sub) => sub.studentId === stu.id)
        ).map(s => ({
          id: s.id,
          name: s.name,
          email: s.email,
          avatar: s.avatar,
        }));
      }
    }

    const totalSubmissions = submissions.length;
    const avgScore =
      totalSubmissions > 0
        ? Number(
            (
              submissions.reduce((sum, s) => sum + Number(s.score), 0) / totalSubmissions
            ).toFixed(1),
          )
        : 0;

    const highestScore = totalSubmissions > 0 ? Math.max(...submissions.map((s) => Number(s.score))) : 0;
    const lowestScore = totalSubmissions > 0 ? Math.min(...submissions.map((s) => Number(s.score))) : 0;
    const passedCount = submissions.filter((s) => Number(s.percentage) >= 50).length;
    const passRate =
      totalSubmissions > 0 ? Number(((passedCount / totalSubmissions) * 100).toFixed(1)) : 0;

    const submittedStudents = new Set(submissions.map((s) => s.studentId)).size;
    const expectedStudents = submittedStudents + unsubmittedStudents.length;
    const completionRate = expectedStudents > 0 ? Number(((submittedStudents / expectedStudents) * 100).toFixed(1)) : 0;

    return {
      quiz,
      stats: {
        totalSubmissions,
        avgScore,
        highestScore,
        lowestScore,
        passRate,
        completionRate,
      },
      submissions: userRole === 'TEACHER' || userRole === 'ADMIN' ? submissions : submissions.map(sub => ({
        ...sub, answers: sub.answers.map(answer => this.maskAnswerForStudent(answer)),
      })),
      unsubmittedStudents,
    };
  }

  async getStudentSubmissions(studentId: string) {
    const submissions = await this.submissionRepo.find({
      where: { studentId },
      order: { createdAt: 'DESC' },
    });
    
    if (submissions.length === 0) return [];

    const [quizzes, attempts] = await Promise.all([
      this.quizRepo.findBy({ id: In([...new Set(submissions.map(sub => sub.quizId))]) }),
      this.attemptRepo.findBy({ submissionId: In(submissions.map(sub => sub.id)) }),
    ]);
    const quizById = new Map(quizzes.map(quiz => [quiz.id, quiz]));
    const attemptBySubmission = new Map(attempts.map(attempt => [attempt.submissionId, attempt]));

    // Attach quiz type and grading status
    const result = [];
    for (const sub of submissions) {
      const quiz = quizById.get(sub.quizId) ?? null;
      const attempt = attemptBySubmission.get(sub.id) ?? null;
      const snapshot = attempt && quiz ? this.getAttemptSnapshot(attempt, quiz) : undefined;
      const visibility = this.getSubmissionVisibility(snapshot, quiz, sub, false);
      result.push({
        ...sub,
        ...(visibility.canViewScore ? {} : {
          score: undefined, maxScore: undefined, percentage: undefined,
          correctCount: undefined, wrongCount: undefined, unansweredCount: undefined,
        }),
        answers: !visibility.canViewAnswers
          ? sub.answers.map(answer => this.maskAnswerForStudent(answer))
          : !visibility.canViewExplanation
            ? sub.answers.map(({ questionExplanation: _explanation, ...answer }) => answer)
            : sub.answers,
        quizType: quiz?.mode || 'QUIZ',
        isFullyGraded: visibility.isFullyGraded,
        isAnswerReleased: visibility.answerReleased,
        canViewScore: visibility.canViewScore,
        canViewCorrectAnswers: visibility.canViewAnswers,
        canViewExplanation: visibility.canViewExplanation,
        answerReleaseAt: visibility.answerReleaseAt,
      });
    }
    return result;
  }

  async gradeSubmission(
    submissionId: string,
    grades: { questionId: string; scoreAwarded: number }[],
    teacherId: string
  ) {
    const sub = await this.submissionRepo.findOneBy({ id: submissionId });
    if (!sub) {
      throw new NotFoundException('Không tìm thấy bài nộp');
    }
    
    // Verify teacher owns the quiz
    const quiz = await this.quizRepo.findOneBy({ id: sub.quizId });
    if (!quiz || quiz.teacherId !== teacherId) {
      throw new ForbiddenException('Bạn không có quyền chấm bài nộp này');
    }

    // Update answers
    sub.answers = sub.answers.map(ans => {
      // If this is an essay and there's a manual grade for it
      const manualGrade = grades.find(g => g.questionId === ans.questionId);
      if (manualGrade && ans.questionType === 'ESSAY') {
        ans.scoreAwarded = Math.min(Number(ans.questionPoints) || 0, Math.max(0, Number(manualGrade.scoreAwarded) || 0));
        if (ans.scoreAwarded > 0) ans.isCorrect = true;
        else ans.isCorrect = false;
        ans.isManuallyGraded = true;
      }

      return ans;
    });

    Object.assign(sub, summarizeAnswers(sub.answers, Number(sub.maxScore) || quiz.totalPoints || 1000));
    return await this.submissionRepo.save(sub);
  }

  /**
   * Chấm lại các bài đã nộp theo đáp án hiện tại của đề. Chỉ chạy khi giáo viên
   * yêu cầu; điểm tối đa của câu, câu chấm tay và nội dung bài làm được giữ nguyên.
   */
  async regradeQuiz(quizId: string, userId: string, userRole?: string) {
    const quiz = await this.quizRepo.findOneBy({ id: quizId });
    if (!quiz) {
      throw new NotFoundException('Không tìm thấy bài kiểm tra');
    }
    if (userRole !== 'ADMIN' && quiz.teacherId !== userId) throw new ForbiddenException('Bạn không có quyền chấm lại bài này');

    const live = new Map<string, QuestionEntity>();
    for (const question of await this.questionRepo.find({ where: { quizId } })) {
      if (question.type === 'ESSAY') question.essayRubric = await this.resolveEssayRubric(question.id, question.essayRubric);
      live.set(question.id, question);
    }

    // Students still working started with the old key, so correct theirs first.
    await this.refreshOpenAttemptKeys(quizId, live);

    const ids = await this.submissionRepo.find({ where: { quizId }, select: { id: true } });
    let regradedCount = 0;
    let changedCount = 0;
    for (const { id } of ids) {
      await this.submissionRepo.manager.transaction(async manager => {
        const repo = manager.getRepository(SubmissionEntity);
        const sub = await repo.createQueryBuilder('sub').setLock('pessimistic_write').where('sub.id = :id', { id }).getOne();
        if (!sub || !Array.isArray(sub.answers)) return;
        const previousScore = Number(sub.score);
        sub.answers = sub.answers.map(answer => this.regradeAnswer(answer, live.get(answer.questionId)));
        Object.assign(sub, summarizeAnswers(sub.answers, Number(sub.maxScore) || quiz.totalPoints || 1000));
        await repo.save(sub);
        regradedCount++;
        if (sub.score !== previousScore) changedCount++;
      });
    }

    return {
      regradedCount,
      changedCount,
      message: regradedCount
        ? `Đã chấm lại ${regradedCount} bài nộp, ${changedCount} bài thay đổi điểm`
        : 'Chưa có bài nộp nào',
    };
  }

  private regradeAnswer(answer: StudentAnswer, question?: QuestionEntity): StudentAnswer {
    if (!question || answer.isManuallyGraded) return answer;
    // A question converted to another type cannot be marked against the old response.
    if (answer.questionType && answer.questionType !== question.type) return answer;
    if (question.type === 'ESSAY' && !getEssayKey(question)) return answer;

    const statementAnswers = answer.statementAnswers
      ?.filter(item => item.answer !== null && question.options.some(option => option.id === item.statementId))
      .map(({ statementId, answer: value }) => ({ statementId, answer: value }));
    return {
      ...answer,
      ...gradeAnswer(
        { ...question, points: Number(answer.questionPoints) || question.points },
        { selectedOptionIds: answer.selectedOptionIds, essayText: answer.essayText, essayImageUrl: answer.essayImageUrl, statementAnswers },
      ),
      // Results show the key stored with the answer, so it has to match the new score.
      ...(answer.questionContent ? {
        questionOptions: question.options, questionEssayRubric: question.essayRubric, questionExplanation: question.explanation || '',
      } : {}),
    };
  }

  /** Only the marking key changes: content, options, points and order stay as the student sees them. */
  private async refreshOpenAttemptKeys(quizId: string, live: Map<string, QuestionEntity>) {
    const open = await this.attemptRepo.find({ where: { quizId, status: 'IN_PROGRESS' as any }, select: { id: true } });
    for (const { id } of open) {
      await this.attemptRepo.manager.transaction(async manager => {
        const repo = manager.getRepository(QuizAttemptEntity);
        const attempt = await repo.createQueryBuilder('attempt').setLock('pessimistic_write').where('attempt.id = :id', { id }).getOne();
        if (!attempt || attempt.submissionId) return;
        const questions = (attempt.quizSnapshot?.questions || attempt.questionSnapshot).map(snapshot => {
          const question = live.get(snapshot.id);
          if (!question || question.type !== snapshot.type) return snapshot;
          const correct = new Map(question.options.map(option => [option.id, option.isCorrect]));
          return {
            ...snapshot, essayRubric: question.essayRubric, explanation: question.explanation || '',
            options: snapshot.options.map(option => correct.has(option.id) ? { ...option, isCorrect: correct.get(option.id) } : option),
          };
        });
        attempt.questionSnapshot = questions;
        if (attempt.quizSnapshot) {
          attempt.quizSnapshot = {
            ...attempt.quizSnapshot, questions, requiresManualEssayGrading: this.requiresManualEssayGrading(questions),
          };
        }
        await repo.save(attempt);
      });
    }
  }
}
