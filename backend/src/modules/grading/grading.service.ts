// ============================================================
// grading.service.ts — NestJS service: orchestrates grading & DB persistence
// ============================================================

import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { QuestionEntity, QuizEntity, SubmissionEntity } from '../../entities/index.js';
import { isAnswerReleased } from '../../common/utils/submission-visibility.util.js';
import { EssayRubricEntity } from './entities/essay-rubric.entity.js';
import { GradingResultEntity } from './entities/grading-result.entity.js';
import { GradeEssayDto, BulkGradeEssayDto } from './dto/grade-essay.dto.js';
import { TeacherReviewDto } from './dto/teacher-review.dto.js';
import { gradeWithRubric } from './rubric/rubric-grader.js';
import { DEFAULT_GRADING_CONFIG, GradingConfig } from './grading.config.js';
import { EssayRubric, GradingResult } from './rubric/rubric.types.js';

export interface GradingUser {
  id: string;
  role: string;
}

@Injectable()
export class GradingService {
  private readonly config: GradingConfig = DEFAULT_GRADING_CONFIG;

  constructor(
    @InjectRepository(EssayRubricEntity)
    private readonly rubricRepo: Repository<EssayRubricEntity>,
    @InjectRepository(GradingResultEntity)
    private readonly resultRepo: Repository<GradingResultEntity>,
    @InjectRepository(QuestionEntity)
    private readonly questionRepo: Repository<QuestionEntity>,
    @InjectRepository(QuizEntity)
    private readonly quizRepo: Repository<QuizEntity>,
    @InjectRepository(SubmissionEntity)
    private readonly submissionRepo: Repository<SubmissionEntity>,
  ) {}

  // ── Ownership ────────────────────────────────────────────────────────────

  private async assertOwnsQuestion(questionId: string, user: GradingUser): Promise<QuestionEntity> {
    const question = await this.questionRepo.findOneBy({ id: questionId });
    if (!question) throw new NotFoundException('Không tìm thấy câu hỏi');

    // A question inside a quiz belongs to the quiz's owner; a bank question to its author.
    const ownerId = question.quizId
      ? (await this.quizRepo.findOneBy({ id: question.quizId }))?.teacherId
      : question.teacherId;
    if (ownerId !== user.id) throw new ForbiddenException('Bạn không có quyền thao tác với câu hỏi này');
    return question;
  }

  private async assertCanAccessSubmission(submissionId: string, user: GradingUser): Promise<SubmissionEntity> {
    const submission = await this.submissionRepo.findOneBy({ id: submissionId });
    if (!submission) throw new NotFoundException('Không tìm thấy bài nộp');
    const quiz = await this.quizRepo.findOneBy({ id: submission.quizId });

    if (user.role === 'TEACHER') {
      if (quiz?.teacherId !== user.id) throw new ForbiddenException('Bạn không có quyền xem bài nộp này');
      return submission;
    }
    // Results list the expected keywords, so a student sees them only once answers are released.
    if (submission.studentId !== user.id) throw new ForbiddenException('Bạn không có quyền xem bài nộp này');
    if (!quiz?.showCorrectAnswers || !isAnswerReleased(quiz.answerReleaseAt)) {
      throw new ForbiddenException('Đáp án của bài này chưa được công bố');
    }
    return submission;
  }

  // ── Rubric CRUD ──────────────────────────────────────────────────────────

  async upsertRubric(rubricData: EssayRubric, user: GradingUser): Promise<EssayRubricEntity> {
    await this.assertOwnsQuestion(rubricData.questionId, user);
    const existing = await this.rubricRepo.findOneBy({
      questionId: rubricData.questionId,
    });

    const entity = existing ?? this.rubricRepo.create({ id: `rubric-${uuidv4()}` });
    entity.questionId = rubricData.questionId;
    entity.acceptedAnswers = rubricData.acceptedAnswers ?? null;
    entity.criteria = rubricData.criteria;
    entity.totalScore = rubricData.totalScore;
    return this.rubricRepo.save(entity);
  }

  async getRubric(questionId: string, user: GradingUser): Promise<EssayRubricEntity> {
    await this.assertOwnsQuestion(questionId, user);
    const rubric = await this.rubricRepo.findOneBy({ questionId });
    if (!rubric) {
      throw new NotFoundException(`Rubric not found for question ${questionId}`);
    }
    return rubric;
  }

  async deleteRubric(questionId: string, user: GradingUser): Promise<void> {
    await this.assertOwnsQuestion(questionId, user);
    await this.rubricRepo.delete({ questionId });
  }

  // ── Grading ──────────────────────────────────────────────────────────────

  /**
   * Grade a single essay answer.
   * If a rubric is stored in DB for the questionId, it takes precedence
   * over the rubric provided in the DTO.
   */
  async gradeEssay(dto: GradeEssayDto, user: GradingUser): Promise<GradingResultEntity> {
    const question = await this.assertOwnsQuestion(dto.questionId, user);
    const submission = await this.assertCanAccessSubmission(dto.submissionId, user);
    if (question.quizId !== submission.quizId) {
      throw new BadRequestException('Câu hỏi không thuộc bài nộp này');
    }

    // Attempt to load stored rubric; fall back to DTO rubric
    let rubric: EssayRubric;
    const storedRubric = await this.rubricRepo.findOneBy({
      questionId: dto.questionId,
    });
    if (storedRubric) {
      rubric = {
        questionId: storedRubric.questionId,
        acceptedAnswers: storedRubric.acceptedAnswers ?? undefined,
        criteria: storedRubric.criteria,
        totalScore: storedRubric.totalScore,
      };
    } else {
      rubric = dto.rubric;
    }

    const gradingResult: GradingResult = gradeWithRubric(
      {
        questionId: dto.questionId,
        submissionId: dto.submissionId,
        studentAnswer: dto.studentAnswer,
        rubric,
      },
      this.config,
    );

    return this.persistResult(gradingResult);
  }

  /** Grade multiple essays in sequence, returns all results */
  async bulkGradeEssay(dto: BulkGradeEssayDto, user: GradingUser): Promise<GradingResultEntity[]> {
    const results: GradingResultEntity[] = [];
    for (const item of dto.items) {
      results.push(await this.gradeEssay(item, user));
    }
    return results;
  }

  // ── Results ──────────────────────────────────────────────────────────────

  async getResultById(id: string, user: GradingUser): Promise<GradingResultEntity> {
    const result = await this.resultRepo.findOneBy({ id });
    if (!result) throw new NotFoundException(`Grading result ${id} not found`);
    await this.assertCanAccessSubmission(result.submissionId, user);
    return result;
  }

  async getResultsBySubmission(submissionId: string, user: GradingUser): Promise<GradingResultEntity[]> {
    await this.assertCanAccessSubmission(submissionId, user);
    return this.resultRepo.find({ where: { submissionId }, order: { createdAt: 'DESC' } });
  }

  async getResultsByQuestion(questionId: string, user: GradingUser): Promise<GradingResultEntity[]> {
    await this.assertOwnsQuestion(questionId, user);
    return this.resultRepo.find({ where: { questionId }, order: { createdAt: 'DESC' } });
  }

  /** Results flagged for review in this teacher's own quizzes */
  async getPendingReviews(user: GradingUser): Promise<GradingResultEntity[]> {
    const quizzes = await this.quizRepo.find({ where: { teacherId: user.id }, select: { id: true } });
    if (!quizzes.length) return [];
    const questions = await this.questionRepo.find({
      where: { quizId: In(quizzes.map((quiz) => quiz.id)) },
      select: { id: true },
    });
    if (!questions.length) return [];

    return this.resultRepo.find({
      where: { questionId: In(questions.map((question) => question.id)), needsReview: true, isReviewed: false },
      order: { createdAt: 'ASC' },
    });
  }

  /** Teacher manually overrides the auto score */
  async teacherReview(
    resultId: string,
    dto: TeacherReviewDto,
    user: GradingUser,
  ): Promise<GradingResultEntity> {
    const result = await this.getResultById(resultId, user);
    result.teacherScore = dto.teacherScore;
    result.teacherComment = dto.teacherComment ?? null;
    result.isReviewed = true;
    return this.resultRepo.save(result);
  }

  // ── Internal ─────────────────────────────────────────────────────────────

  private async persistResult(gr: GradingResult): Promise<GradingResultEntity> {
    // Check if already graded (idempotent: update if exists)
    const existing = await this.resultRepo.findOne({
      where: { submissionId: gr.submissionId, questionId: gr.questionId },
    });

    const entity: GradingResultEntity =
      existing ??
      this.resultRepo.create({ id: `gr-${uuidv4()}` });

    entity.submissionId = gr.submissionId;
    entity.questionId = gr.questionId;
    entity.originalAnswer = gr.originalAnswer;
    entity.normalizedAnswer = gr.normalizedAnswer;
    entity.score = gr.score;
    entity.maxScore = gr.maxScore;
    entity.winningTier = gr.winningTier;
    entity.criteriaDetails = gr.criteriaDetails;
    entity.decisionLog = gr.decisionLog;
    entity.confidence = gr.confidence;
    entity.needsReview = gr.needsReview;
    entity.gradedAt = gr.gradedAt;
    // Reset review if re-graded
    if (!existing) {
      entity.isReviewed = false;
      entity.teacherScore = null;
      entity.teacherComment = null;
    }

    return this.resultRepo.save(entity);
  }
}
