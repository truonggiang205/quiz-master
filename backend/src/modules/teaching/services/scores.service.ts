import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ScoreRecordEntity, AssessmentType } from '../entities/score-record.entity.js';
import { ClassEntity } from '../../../entities/class.entity.js';
import { UserEntity } from '../../../entities/user.entity.js';
import { ensureClass } from '../utils/ensure-class.util.js';
import { TeacherStudentEntity } from '../../students/entities/teacher-student.entity.js';
import { LessonEntity } from '../entities/lesson.entity.js';
import { QuizEntity } from '../../../entities/quiz.entity.js';
import { SubmissionEntity } from '../../../entities/submission.entity.js';
import { CreateScoreDto, UpdateScoreDto } from '../dto/score.dto.js';
import { findStudentProfile, resolveStudentProfile } from '../utils/student-profile.util.js';
import { parseExcelDate } from '../utils/excel-cell.util.js';
import { readFirstSheet, writeSheet } from '../../../common/utils/excel.util.js';
import { vietnamToday } from '../../../common/utils/vietnam-date.util.js';
import crypto from 'crypto';

/** MANUAL: giáo viên nhập. ONLINE: lấy trực tiếp từ bài nộp, không lưu vào sổ điểm. */
export type ScoreSource = 'MANUAL' | 'ONLINE';

export interface ScoreMatrixCell {
  id: string;
  score: number;
  maxScore: number;
  date: string;
  source: ScoreSource;
}

export interface ScoreMatrixAssessment {
  key: string;
  name: string;
  type: AssessmentType;
  source: ScoreSource;
  quizId?: string;
}

export interface OnlineScore {
  id: string;
  teacherId: string;
  classId: string;
  studentId: string;
  lessonId: null;
  lesson: null;
  assessmentType: AssessmentType;
  assessmentName: string;
  score: number;
  maxScore: number;
  date: string;
  comment: string;
  source: 'ONLINE';
  quizId: string;
  submissionId: string;
  student: { id: string; name: string; fullName: string; email: string };
  class: { id: string; name: string };
  createdAt: Date;
  updatedAt: Date;
}

const ONLINE_ID_PREFIX = 'online-';

export interface ScoreMatrixStudent {
  studentId: string;
  studentName: string;
  studentEmail: string;
  scores: Record<string, ScoreMatrixCell>;
  averageScore: number;
  totalAssessments: number;
}

export interface ScoreMatrixResponse {
  classId: string;
  className: string;
  assessments: ScoreMatrixAssessment[];
  students: ScoreMatrixStudent[];
  classAverage: number;
}

/** Một học sinh của lớp, gom id tài khoản và id hồ sơ (điểm được lưu theo id hồ sơ). */
interface RosterStudent {
  userId: string | null;
  profileIds: string[];
  name: string;
  email: string;
}

@Injectable()
export class ScoresService {
  constructor(
    @InjectRepository(ScoreRecordEntity)
    private readonly scoreRepo: Repository<ScoreRecordEntity>,
    @InjectRepository(ClassEntity)
    private readonly classRepo: Repository<ClassEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(LessonEntity)
    private readonly lessonRepo: Repository<LessonEntity>,
    @InjectRepository(TeacherStudentEntity)
    private readonly teacherStudentRepo?: Repository<TeacherStudentEntity>,
    @InjectRepository(QuizEntity)
    private readonly quizRepo?: Repository<QuizEntity>,
    @InjectRepository(SubmissionEntity)
    private readonly submissionRepo?: Repository<SubmissionEntity>,
  ) {}

  private validateScoreRange(score: number, maxScore: number) {
    if (score < 0) {
      throw new BadRequestException('Điểm số không được nhỏ hơn 0');
    }
    if (maxScore <= 0) {
      throw new BadRequestException('Thang điểm tối đa phải lớn hơn 0');
    }
    if (score > maxScore) {
      throw new BadRequestException(
        `Điểm số (${score}) không được vượt quá thang điểm tối đa (${maxScore})`,
      );
    }
  }

  async getScores(
    teacherId: string,
    query: {
      classId?: string;
      studentId?: string;
      lessonId?: string;
      assessmentType?: AssessmentType;
      startDate?: string;
      endDate?: string;
    },
  ) {
    const qb = this.scoreRepo
      .createQueryBuilder('score')
      .leftJoinAndSelect('score.student', 'student')
      .leftJoinAndSelect('score.class', 'class')
      .leftJoinAndSelect('score.lesson', 'lesson')
      .where('score.teacherId = :teacherId', { teacherId });

    if (query.classId) {
      qb.andWhere('score.classId = :classId', { classId: query.classId });
    }

    if (query.studentId) {
      const profile = await findStudentProfile(this.teacherStudentRepo, teacherId, query.studentId);
      qb.andWhere('score.studentId = :studentId', { studentId: profile?.id ?? query.studentId });
    }

    if (query.lessonId) {
      qb.andWhere('score.lessonId = :lessonId', { lessonId: query.lessonId });
    }

    if (query.assessmentType) {
      qb.andWhere('score.assessmentType = :assessmentType', {
        assessmentType: query.assessmentType,
      });
    }

    if (query.startDate && query.endDate) {
      qb.andWhere('score.date BETWEEN :startDate AND :endDate', {
        startDate: query.startDate,
        endDate: query.endDate,
      });
    }

    qb.orderBy('score.date', 'DESC').addOrderBy('score.createdAt', 'DESC');

    // `name` là getter của entity nên không có trong JSON trả về, phải gán tường minh
    const manualScores = (await qb.getMany()).map((score) => ({
      ...score,
      source: 'MANUAL' as const,
      student: score.student ? { ...score.student, name: score.student.fullName } : null,
    }));

    // Bài làm online không gắn với buổi học và luôn thuộc loại QUIZ
    if (query.lessonId || (query.assessmentType && query.assessmentType !== 'QUIZ')) {
      return manualScores;
    }
    const onlineScores = await this.getOnlineScores(teacherId, query);
    return [...manualScores, ...onlineScores].sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
    );
  }

  /** Điểm bài làm online của một học sinh, để hồ sơ học sinh khớp với sổ điểm. */
  getStudentOnlineScores(teacherId: string, studentId: string): Promise<OnlineScore[]> {
    return this.getOnlineScores(teacherId, { studentId });
  }

  /** Bài còn câu tự luận chưa chấm thì điểm chưa phải điểm cuối. Bài cũ có thể thiếu questionType. */
  private isPendingGrading(submission: SubmissionEntity): boolean {
    return (submission.answers || []).some(
      (answer) =>
        (!answer.questionType || answer.questionType === 'ESSAY') &&
        (answer.isCorrect === undefined || answer.isCorrect === null) &&
        !answer.isManuallyGraded,
    );
  }

  /**
   * Điểm bài kiểm tra online của giáo viên, quy về hệ 10. Mỗi học sinh lấy lần nộp mới nhất của
   * từng đề; bỏ qua đề ôn tập, bài chưa chấm xong và bài giáo viên đã tự nhập điểm cùng tên.
   */
  private async getOnlineScores(
    teacherId: string,
    query: { classId?: string; studentId?: string; startDate?: string; endDate?: string },
    knownRoster?: RosterStudent[],
  ): Promise<OnlineScore[]> {
    if (!this.quizRepo || !this.submissionRepo) return [];

    // Danh sách học sinh cần lấy điểm; undefined nghĩa là mọi học sinh đã làm đề của giáo viên
    let roster = knownRoster;
    if (query.classId && !roster) {
      const classEntity = await this.classRepo.findOne({
        where: { id: query.classId },
        relations: { students: true },
      });
      if (classEntity && classEntity.teacherId !== teacherId) return [];
      // Chỉ đọc: không tạo lớp 1-1 khi xem điểm
      roster = await this.getClassRoster(
        teacherId,
        classEntity ?? ({ id: query.classId, students: [] } as unknown as ClassEntity),
      );
    }
    if (query.studentId) {
      const { studentId } = query;
      if (roster) {
        roster = roster.filter((r) => r.userId === studentId || r.profileIds.includes(studentId));
      } else {
        const profile = await findStudentProfile(this.teacherStudentRepo, teacherId, studentId);
        roster = [{
          userId: profile ? profile.studentAccountId : studentId,
          profileIds: profile ? [profile.id] : [],
          name: profile?.fullName || '',
          email: profile?.email || '',
        }];
      }
    }
    const accountIds = roster?.flatMap((r) => (r.userId ? [r.userId] : []));
    if (accountIds?.length === 0) return [];

    const rosterIds = new Set(roster?.flatMap((r) => [...(r.userId ? [r.userId] : []), ...r.profileIds]));
    const quizzes = (
      await this.quizRepo.find({ where: { teacherId }, order: { createdAt: 'ASC' } })
    ).filter((quiz) => {
      if (quiz.mode === 'PRACTICE') return false;
      if (!query.classId || quiz.classId === query.classId) return true;
      return !quiz.classId && (quiz.assignedStudentIds || []).some((id) => rosterIds.has(id));
    });
    if (quizzes.length === 0) return [];

    const submissions = await this.submissionRepo.find({
      where: {
        quizId: In(quizzes.map((q) => q.id)),
        ...(accountIds ? { studentId: In(accountIds) } : {}),
      },
      order: { createdAt: 'DESC' },
    });
    const latest = new Map<string, SubmissionEntity>();
    for (const submission of submissions) {
      const key = `${submission.quizId}__${submission.studentId}`;
      if (!latest.has(key)) latest.set(key, submission);
    }
    const graded = [...latest.values()].filter((submission) => !this.isPendingGrading(submission));
    if (graded.length === 0) return [];

    const profiles = this.teacherStudentRepo
      ? await this.teacherStudentRepo.find({
          where: { teacherId, studentAccountId: In([...new Set(graded.map((s) => s.studentId))]) },
        })
      : [];
    const classIds = [...new Set(quizzes.flatMap((q) => (q.classId ? [q.classId] : [])))];
    if (query.classId && !classIds.includes(query.classId)) classIds.push(query.classId);
    const classes = classIds.length > 0 ? await this.classRepo.find({ where: { id: In(classIds), teacherId } }) : [];
    const manualQuizScores = await this.scoreRepo.find({ where: { teacherId, assessmentType: 'QUIZ' } });
    const normalizeName = (name?: string) => (name || '').trim().toLowerCase();

    const quizById = new Map(quizzes.map((quiz) => [quiz.id, quiz]));
    const quizOrder = new Map(quizzes.map((quiz, index) => [quiz.id, index]));
    graded.sort((a, b) => quizOrder.get(a.quizId)! - quizOrder.get(b.quizId)!);

    return graded.flatMap((submission) => {
      const quiz = quizById.get(submission.quizId)!;
      const ownProfiles = profiles.filter((p) => p.studentAccountId === submission.studentId);
      const studentIds = [submission.studentId, ...ownProfiles.map((p) => p.id)];
      const studentId = ownProfiles[0]?.id ?? submission.studentId;
      const studentName = ownProfiles[0]?.fullName || submission.studentName || 'Học sinh';
      const classId = query.classId || quiz.classId || `private-${submission.studentId}`;

      const submittedAt = new Date(submission.submittedAt || submission.createdAt);
      const date = vietnamToday(Number.isNaN(submittedAt.getTime()) ? new Date(submission.createdAt) : submittedAt);
      if (query.startDate && query.endDate && (date < query.startDate || date > query.endDate)) return [];

      const enteredByTeacher = manualQuizScores.some(
        (sc) =>
          studentIds.includes(sc.studentId) &&
          (sc.classId === classId || (!query.classId && !quiz.classId)) &&
          normalizeName(sc.assessmentName) === normalizeName(quiz.title),
      );
      if (enteredByTeacher) return [];

      const maxScore = Number(submission.maxScore) > 0 ? Number(submission.maxScore) : 10;
      return [{
        id: `${ONLINE_ID_PREFIX}${submission.id}`,
        teacherId,
        classId,
        studentId,
        lessonId: null,
        lesson: null,
        assessmentType: 'QUIZ' as const,
        assessmentName: quiz.title,
        score: Number(((Number(submission.score) / maxScore) * 10).toFixed(2)),
        maxScore: 10,
        date,
        comment: '',
        source: 'ONLINE' as const,
        quizId: quiz.id,
        submissionId: submission.id,
        student: {
          id: studentId,
          name: studentName,
          fullName: studentName,
          email: ownProfiles[0]?.email || submission.studentEmail || '',
        },
        class: { id: classId, name: classes.find((c) => c.id === classId)?.name || `Kèm 1-1: ${studentName}` },
        createdAt: submission.createdAt,
        updatedAt: submission.updatedAt,
      }];
    });
  }

  private assertEditable(id: string) {
    if (id.startsWith(ONLINE_ID_PREFIX)) {
      throw new BadRequestException('Điểm bài làm online được lấy tự động, hãy chấm lại trong trang kết quả bài kiểm tra');
    }
  }

  /** Danh sách học sinh của lớp, gồm cả học sinh thủ công (không có tài khoản) ở lớp 1-1. */
  private async getClassRoster(teacherId: string, classEntity: ClassEntity): Promise<RosterStudent[]> {
    const users = classEntity.students || [];
    const profiles =
      this.teacherStudentRepo && users.length > 0
        ? await this.teacherStudentRepo.find({
            where: { teacherId, studentAccountId: In(users.map((u) => u.id)) },
          })
        : [];

    const roster: RosterStudent[] = users.map((u) => ({
      userId: u.id,
      profileIds: profiles.filter((p) => p.studentAccountId === u.id).map((p) => p.id),
      name: u.name,
      email: u.email,
    }));

    if (classEntity.id.startsWith('private-')) {
      const rawStudentId = classEntity.id.replace('private-', '');
      const profile = await findStudentProfile(this.teacherStudentRepo, teacherId, rawStudentId);
      if (profile && !roster.some((r) => r.profileIds.includes(profile.id))) {
        roster.push({
          userId: profile.studentAccountId,
          profileIds: [profile.id],
          name: profile.fullName,
          email: profile.email || profile.studentAccount?.email || '',
        });
      }
    }
    return roster;
  }

  async getScoreById(teacherId: string, id: string) {
    const score = await this.scoreRepo.findOne({
      where: { id },
      relations: { student: true, class: true, lesson: true },
    });

    if (!score) {
      throw new NotFoundException('Không tìm thấy bản ghi điểm');
    }

    if (score.teacherId !== teacherId) {
      throw new ForbiddenException('Bạn không có quyền truy cập điểm này');
    }

    return score;
  }

  ensureClass(teacherId: string, classId: string) {
    return ensureClass({ classRepo: this.classRepo, userRepo: this.userRepo, teacherStudentRepo: this.teacherStudentRepo }, teacherId, classId);
  }

  async createScore(teacherId: string, dto: CreateScoreDto) {
    const maxScore = dto.maxScore ?? 10;
    this.validateScoreRange(dto.score, maxScore);

    // Validate class ownership (supporting both group & private 1-on-1 tutoring classes)
    const classEntity = await this.ensureClass(teacherId, dto.classId);

    if (!classEntity) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }

    if (classEntity.teacherId !== teacherId) {
      throw new ForbiddenException('Bạn không có quyền nhập điểm cho lớp học này');
    }

    // Điểm có FK tới teacher_student_profiles, nên nhận cả id tài khoản lẫn id hồ sơ rồi quy về id hồ sơ
    const roster = await this.getClassRoster(teacherId, classEntity);
    const isStudentInClass = roster.some(
      (r) => r.userId === dto.studentId || r.profileIds.includes(dto.studentId),
    );
    if (!isStudentInClass) {
      throw new BadRequestException('Học sinh này không thuộc lớp học được chọn');
    }
    const profile = await resolveStudentProfile(
      { teacherStudentRepo: this.teacherStudentRepo, userRepo: this.userRepo },
      teacherId,
      dto.studentId,
      classEntity,
    );

    // If lessonId is provided, validate lesson belongs to teacher and class
    let lesson: LessonEntity | null = null;
    if (dto.lessonId) {
      lesson = await this.lessonRepo.findOne({ where: { id: dto.lessonId } });
      if (!lesson) {
        throw new NotFoundException('Không tìm thấy buổi học liên kết');
      }
      if (lesson.teacherId !== teacherId || lesson.classId !== dto.classId) {
        throw new BadRequestException('Buổi học không khớp với lớp hoặc giáo viên');
      }
    }

    const newScore = this.scoreRepo.create({
      id: `scr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      teacherId,
      classId: dto.classId,
      studentId: profile.id,
      lessonId: lesson ? lesson.id : null,
      assessmentType: dto.assessmentType,
      assessmentName: dto.assessmentName,
      score: dto.score,
      maxScore,
      date: dto.date,
      comment: dto.comment || '',
    });

    return await this.scoreRepo.save(newScore);
  }

  async updateScore(teacherId: string, id: string, dto: UpdateScoreDto) {
    this.assertEditable(id);
    const score = await this.getScoreById(teacherId, id);

    const newScoreValue = dto.score ?? score.score;
    const newMaxScore = dto.maxScore ?? score.maxScore;
    this.validateScoreRange(newScoreValue, newMaxScore);

    score.assessmentType = dto.assessmentType ?? score.assessmentType;
    score.assessmentName = dto.assessmentName ?? score.assessmentName;
    score.score = newScoreValue;
    score.maxScore = newMaxScore;
    score.date = dto.date ?? score.date;
    score.comment = dto.comment ?? score.comment;

    return await this.scoreRepo.save(score);
  }

  async deleteScore(teacherId: string, id: string) {
    this.assertEditable(id);
    const score = await this.getScoreById(teacherId, id);
    await this.scoreRepo.remove(score);
    return { success: true, message: 'Đã xóa điểm thành công' };
  }

  async getClassScoreMatrix(teacherId: string, classId: string): Promise<ScoreMatrixResponse> {
    const classEntity = await this.ensureClass(teacherId, classId);

    if (!classEntity) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }

    if (classEntity.teacherId !== teacherId) {
      throw new ForbiddenException('Bạn không có quyền xem bảng điểm của lớp này');
    }

    const scores = await this.scoreRepo.find({
      where: { classId, teacherId },
      relations: { student: true },
      order: { date: 'ASC', createdAt: 'ASC' },
    });

    // Extract unique assessment definitions (Key: assessmentType + Name)
    const assessmentMap = new Map<string, ScoreMatrixAssessment>();
    for (const sc of scores) {
      const key = `${sc.assessmentType}__${sc.assessmentName}`;
      if (!assessmentMap.has(key)) {
        assessmentMap.set(key, {
          key,
          name: sc.assessmentName,
          type: sc.assessmentType,
          source: 'MANUAL',
        });
      }
    }

    const roster = await this.getClassRoster(teacherId, classEntity);
    const onlineScores = await this.getOnlineScores(teacherId, { classId }, roster);
    for (const sc of onlineScores) {
      const key = `ONLINE__${sc.quizId}`;
      if (!assessmentMap.has(key)) {
        assessmentMap.set(key, { key, name: sc.assessmentName, type: sc.assessmentType, source: 'ONLINE', quizId: sc.quizId });
      }
    }
    const assessments = Array.from(assessmentMap.values());

    // Học sinh đã rời lớp vẫn còn điểm: giữ lại trong bảng thay vì làm mất điểm
    for (const sc of scores) {
      if (!roster.some((r) => r.profileIds.includes(sc.studentId))) {
        roster.push({
          userId: sc.student?.studentAccountId ?? null,
          profileIds: [sc.studentId],
          name: sc.student?.fullName || '',
          email: sc.student?.email || '',
        });
      }
    }

    // Build matrix for each student
    const studentRows: ScoreMatrixStudent[] = [];
    let totalScoreAll = 0;
    let totalAssessmentsAll = 0;

    for (const student of roster) {
      const studentScores = scores.filter((sc) => student.profileIds.includes(sc.studentId));
      const studentOnlineScores = onlineScores.filter(
        (sc) => sc.studentId === student.userId || student.profileIds.includes(sc.studentId),
      );
      const scoreObj: Record<string, ScoreMatrixCell> = {};

      let studentNormalizedSum = 0;
      for (const sc of studentScores) {
        const key = `${sc.assessmentType}__${sc.assessmentName}`;
        scoreObj[key] = {
          id: sc.id,
          score: sc.score,
          maxScore: sc.maxScore,
          date: sc.date,
          source: 'MANUAL',
        };
        // Normalize to scale 10: (score / maxScore) * 10
        studentNormalizedSum += (sc.score / sc.maxScore) * 10;
      }
      for (const sc of studentOnlineScores) {
        scoreObj[`ONLINE__${sc.quizId}`] = {
          id: sc.id,
          score: sc.score,
          maxScore: sc.maxScore,
          date: sc.date,
          source: 'ONLINE',
        };
        studentNormalizedSum += sc.score;
      }

      const count = studentScores.length + studentOnlineScores.length;
      const averageScore = count > 0 ? Number((studentNormalizedSum / count).toFixed(2)) : 0;

      if (count > 0) {
        totalScoreAll += studentNormalizedSum;
        totalAssessmentsAll += count;
      }

      studentRows.push({
        studentId: student.profileIds[0] ?? student.userId ?? '',
        studentName: student.name,
        studentEmail: student.email,
        scores: scoreObj,
        averageScore,
        totalAssessments: count,
      });
    }

    const classAverage =
      totalAssessmentsAll > 0 ? Number((totalScoreAll / totalAssessmentsAll).toFixed(2)) : 0;

    return {
      classId: classEntity.id,
      className: classEntity.name,
      assessments,
      students: studentRows,
      classAverage,
    };
  }

  async exportScoresToExcel(
    teacherId: string,
    query: { classId?: string; studentId?: string },
  ): Promise<Buffer> {
    if (query.classId) {
      const matrix = await this.getClassScoreMatrix(teacherId, query.classId);
      const headers = [
        'STT',
        'Học sinh',
        'Email',
        ...matrix.assessments.map((ass) => (ass.source === 'ONLINE' ? `${ass.name} (Online)` : ass.name)),
        'Điểm trung bình (hệ 10)',
      ];
      const rows = matrix.students.map((st, idx) => [
        idx + 1,
        st.studentName,
        st.studentEmail,
        ...matrix.assessments.map((ass) => {
          const sc = st.scores[ass.key];
          return sc ? `${sc.score}/${sc.maxScore}` : '-';
        }),
        st.averageScore,
      ]);

      return writeSheet('BangDiem', [headers, ...rows]);
    }

    const scores = await this.getScores(teacherId, query);
    const headers = [
      'STT',
      'Học sinh',
      'Email',
      'Lớp học',
      'Nguồn',
      'Loại đánh giá',
      'Tên bài kiểm tra',
      'Điểm đạt được',
      'Thang điểm',
      'Ngày chấm',
      'Nhận xét',
    ];
    const rows = scores.map((sc, idx) => [
      idx + 1,
      sc.student?.name || '',
      sc.student?.email || '',
      sc.class?.name || '',
      sc.source === 'ONLINE' ? 'Bài online' : 'Giáo viên nhập',
      sc.assessmentType,
      sc.assessmentName,
      sc.score,
      sc.maxScore,
      sc.date,
      sc.comment || '',
    ]);
    return writeSheet('DanhSachDiem', [headers, ...rows]);
  }

  async importScoresFromExcel(
    teacherId: string,
    classId: string,
    fileBuffer: Buffer,
  ): Promise<{ successCount: number; errors: string[] }> {
    const classEntity = await this.ensureClass(teacherId, classId);

    if (!classEntity) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }

    if (classEntity.teacherId !== teacherId) {
      throw new ForbiddenException('Bạn không có quyền nhập điểm cho lớp này');
    }

    const [headerRow = [], ...dataRows] = await readFirstSheet(fileBuffer);
    const headers = headerRow.map((cell) => String(cell ?? '').trim());
    const rawRows = dataRows
      .map((cells, index) => ({
        rowNum: index + 2,
        row: Object.fromEntries(headers.map((header, column) => [header, cells[column]])),
        isEmpty: cells.every((cell) => cell === undefined || cell === ''),
      }))
      .filter(({ isEmpty }) => !isEmpty);
    if (rawRows.length === 0) {
      throw new BadRequestException('Sheet đầu tiên của file Excel trống');
    }

    const roster = await this.getClassRoster(teacherId, classEntity);
    const existingScores = await this.scoreRepo.find({ where: { teacherId, classId: classEntity.id } });
    let successCount = 0;
    const errors: string[] = [];

    for (const { row, rowNum } of rawRows) {
      const email = String(row['Email'] || row['email'] || '').trim();
      const assessmentName = String(
        row['Tên bài kiểm tra'] || row['Bài kiểm tra'] || row['AssessmentName'] || '',
      ).trim();
      // Ô trống không phải điểm 0, và "8,5" là cách viết số thập phân quen thuộc
      const parseNumber = (value: unknown) => {
        const text = String(value ?? '').trim().replace(',', '.');
        return text === '' ? undefined : Number(text);
      };
      const score = parseNumber(row['Điểm đạt được'] ?? row['Điểm'] ?? row['Score']);
      const maxScore = parseNumber(row['Thang điểm'] ?? row['MaxScore']) ?? 10;
      const date = parseExcelDate(row['Ngày chấm'] || row['Ngày'] || row['Date']);
      const typeStr = String(row['Loại đánh giá'] || row['Loại'] || 'QUIZ').trim().toUpperCase();
      const comment = String(row['Nhận xét'] || row['Comment'] || '').trim();

      if (!email || !assessmentName || score === undefined || !date) {
        errors.push(`Dòng ${rowNum}: Thiếu Email, Tên bài kiểm tra, Điểm hoặc Ngày không hợp lệ`);
        continue;
      }

      if (isNaN(score) || isNaN(maxScore) || score < 0 || maxScore <= 0 || score > maxScore) {
        errors.push(`Dòng ${rowNum}: Điểm số không hợp lệ (0 <= điểm <= thang điểm)`);
        continue;
      }

      const student = roster.find((s) => s.email.toLowerCase() === email.toLowerCase());
      if (!student) {
        errors.push(`Dòng ${rowNum}: Học sinh "${email}" không thuộc lớp này`);
        continue;
      }

      const validTypes: AssessmentType[] = [
        'QUIZ',
        'HOMEWORK',
        'MIDTERM',
        'FINAL',
        'ORAL',
        'PRACTICE',
        'OTHER',
      ];
      const assessmentType: AssessmentType = validTypes.includes(typeStr as any)
        ? (typeStr as AssessmentType)
        : 'QUIZ';

      // Nhập lại cùng một file không được cộng điểm hai lần vào điểm trung bình
      const existing = existingScores.find(
        (sc) =>
          student.profileIds.includes(sc.studentId) &&
          sc.assessmentType === assessmentType &&
          sc.assessmentName.trim().toLowerCase() === assessmentName.toLowerCase() &&
          sc.date === date,
      );
      if (existing) {
        const isSame = Math.abs(existing.score - score) < 0.001 && Math.abs(existing.maxScore - maxScore) < 0.001;
        errors.push(
          isSame
            ? `Dòng ${rowNum}: Điểm "${assessmentName}" của ${email} đã có trong sổ (bỏ qua)`
            : `Dòng ${rowNum}: "${assessmentName}" ngày ${date} của ${email} đã có điểm ${existing.score}/${existing.maxScore}. Hãy sửa điểm đó trong sổ nếu muốn thay đổi`,
        );
        continue;
      }

      const saved = await this.createScore(teacherId, {
        classId: classEntity.id,
        studentId: (student.profileIds[0] ?? student.userId)!,
        assessmentName,
        assessmentType,
        score,
        maxScore,
        date,
        comment,
      });
      existingScores.push(saved);
      successCount++;
    }

    return { successCount, errors };
  }
}
