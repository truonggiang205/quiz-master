import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ClassEntity } from '../../entities/class.entity.js';
import { UserEntity } from '../../entities/user.entity.js';
import { QuizEntity } from '../../entities/quiz.entity.js';
import { SubmissionEntity } from '../../entities/submission.entity.js';
import { createId } from '../../common/utils/id.util.js';
import { CreateClassDto, JoinClassDto } from './dto/classroom.dto.js';
import { TeacherStudentEntity } from '../students/entities/teacher-student.entity.js';
import { LessonEntity, TuitionItemEntity } from '../teaching/entities/index.js';
import * as bcrypt from 'bcrypt';
import { readFirstSheet, writeSheet } from '../../common/utils/excel.util.js';
import { addToRelation, removeFromRelation } from '../../common/utils/relation.util.js';
import crypto from 'crypto';

export interface ClassroomStats {
  totalStudents: number;
  activeStudents: number;
  inactiveStudents: number;
  quizCount: number;
  completionRate: number;
  avgScore: number;
  scoreDistribution: { label: string; count: number }[];
  recentQuizScores: { id: string; title: string; avgScore: number; totalAttempts: number }[];
}

export type ClassroomMember =
  | UserEntity
  | {
      id: string;
      studentAccountId?: string | null;
      userId?: string | null;
      name?: string;
      email?: string;
      avatar?: string | null;
      isActive?: boolean;
    };

export interface ImportStudentError {
  row: number;
  email?: string;
  name?: string;
  message: string;
}

export interface ImportStudentResult {
  successCount: number;
  /** Trong số thành công, các dòng chưa có tài khoản nên chỉ được lưu hồ sơ, chưa vào lớp. */
  profileOnlyCount: number;
  skippedCount: number;
  errorCount: number;
  totalRows: number;
  errors: ImportStudentError[];
}

/** What a student may see of the teacher. */
function toPublicTeacher(teacher?: UserEntity | null) {
  if (!teacher) return undefined;
  const { id, name, email, avatar, school, role } = teacher;
  return { id, name, email, avatar, school, role };
}

/** What a student may see of a classmate: no email, phone or date of birth. */
function toClassmate(student: UserEntity) {
  const { id, name, avatar } = student;
  return { id, name, avatar };
}

/** Raw scores depend on the quiz total, so averages use the percentage. */
const toTenPointScale = (submission: SubmissionEntity) => (Number(submission.percentage) || 0) / 10;

@Injectable()
export class ClassroomsService {
  constructor(
    @InjectRepository(ClassEntity)
    private readonly classRepo: Repository<ClassEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(QuizEntity)
    private readonly quizRepo: Repository<QuizEntity>,
    @InjectRepository(SubmissionEntity)
    private readonly submissionRepo: Repository<SubmissionEntity>,
    @InjectRepository(TeacherStudentEntity)
    private readonly teacherStudentRepo: Repository<TeacherStudentEntity>,
    @Optional()
    @InjectRepository(LessonEntity)
    private readonly lessonRepo?: Repository<LessonEntity>,
    @Optional()
    @InjectRepository(TuitionItemEntity)
    private readonly tuitionRepo?: Repository<TuitionItemEntity>,
  ) {}

  // Sinh mã lớp ngẫu nhiên dạng: SUBJECT-XXXX (Ví dụ: MATH-A8F2)
  private generateInviteCode(subject?: string): string {
    const prefix = subject ? subject.substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '') : 'CLASS';
    const randomStr = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${randomStr}`;
  }

  // Helper tính toán thống kê thực tế cho lớp học
  private async calculateClassStats(
    classId: string,
    students: ClassroomMember[],
    teacherId?: string,
  ): Promise<ClassroomStats> {
    const totalStudents = students.length;
    const activeStudents = students.filter((s: ClassroomMember) => s.isActive !== false).length;
    const inactiveStudents = students.filter((s: ClassroomMember) => s.isActive === false).length;

    let quizzes: QuizEntity[] = [];

    if (classId.startsWith('private-')) {
      const studentId = classId.replace('private-', '');

      // 1. Quizzes assigned to private class or specifically to student
      if (typeof this.quizRepo?.createQueryBuilder === 'function') {
        quizzes = await this.quizRepo
          .createQueryBuilder('quiz')
          .where('quiz.classId = :classId', { classId })
          .orWhere('JSON_CONTAINS(quiz.assignedStudentIds, :sIdStr)', { sIdStr: `"${studentId}"` })
          .orderBy('quiz.createdAt', 'DESC')
          .getMany();
      } else if (typeof this.quizRepo?.find === 'function') {
        quizzes = await this.quizRepo.find({
          where: { classId },
          order: { createdAt: 'DESC' },
        });
      }

      // 2. Also find any quiz that this student has submissions for
      if (typeof this.submissionRepo?.find === 'function') {
        const candidateSubsIds = Array.from(
          new Set(
            [
              studentId,
              ...students.map((s: ClassroomMember) => s.id),
              ...students.map((s: ClassroomMember) => ('studentAccountId' in s ? s.studentAccountId : null) || ('userId' in s ? s.userId : null)),
            ].filter((id): id is string => Boolean(id)),
          ),
        );
        const studentSubs = await this.submissionRepo.find({
          where: { studentId: In(candidateSubsIds) },
          select: { quizId: true },
        });
        const submittedQuizIds = Array.from(new Set(studentSubs.map((s) => s.quizId)));
        if (submittedQuizIds.length > 0 && typeof this.quizRepo?.find === 'function') {
          const extraQuizzes = await this.quizRepo.find({
            where: { id: In(submittedQuizIds) },
          });
          const existingIds = new Set(quizzes.map((q) => q.id));
          for (const eq of extraQuizzes) {
            if (!existingIds.has(eq.id)) {
              quizzes.push(eq);
            }
          }
        }
      }
    } else {
      if (typeof this.quizRepo?.find === 'function') {
        quizzes = await this.quizRepo.find({
          where: { classId },
          order: { createdAt: 'DESC' },
        });
      }
    }

    // A student can have several teachers. A 1-1 class must not show one teacher
    // the quizzes and scores that belong to another.
    if (teacherId) quizzes = quizzes.filter((q) => q.teacherId === teacherId);

    const quizCount = quizzes.length;

    if (quizCount === 0 || totalStudents === 0) {
      return {
        totalStudents,
        activeStudents,
        inactiveStudents,
        quizCount: 0,
        completionRate: 0,
        avgScore: 0,
        scoreDistribution: [
          { label: '0-5', count: 0 },
          { label: '5-7', count: 0 },
          { label: '7-8.5', count: 0 },
          { label: '8.5-10', count: 0 },
        ],
        recentQuizScores: [],
      };
    }

    const quizIds = quizzes.map((q) => q.id);
    let submissions: SubmissionEntity[] = [];
    if (quizIds.length > 0 && typeof this.submissionRepo?.find === 'function') {
      submissions = await this.submissionRepo.find({
        where: { quizId: In(quizIds) },
      });
    }

    // Filter submissions strictly for this class or private student
    if (classId.startsWith('private-')) {
      const studentId = classId.replace('private-', '');
      const validStudentIds = new Set(
        [
          studentId,
          ...students.map((s: ClassroomMember) => s.id),
          ...students.map((s: ClassroomMember) => ('studentAccountId' in s ? s.studentAccountId : null) || ('userId' in s ? s.userId : null)),
        ].filter((id): id is string => Boolean(id)),
      );
      submissions = submissions.filter((s) => validStudentIds.has(s.studentId));
    } else {
      const classStudentIds = new Set(students.map((s: ClassroomMember) => s.id));
      if (classStudentIds.size > 0) {
        submissions = submissions.filter((s) => classStudentIds.has(s.studentId));
      }
    }

    const totalSubmissions = submissions.length;
    const avgScore =
      totalSubmissions > 0
        ? Number(
            (
              submissions.reduce((acc, sub) => acc + toTenPointScale(sub), 0) /
              totalSubmissions
            ).toFixed(1),
          )
        : 0;

    const totalExpectedSubmissions = totalStudents * quizCount;
    const completionRate =
      totalExpectedSubmissions > 0
        ? Math.min(100, Math.round((totalSubmissions / totalExpectedSubmissions) * 100))
        : 0;

    // Phân bố điểm số thực tế
    let bucket0to5 = 0;
    let bucket5to7 = 0;
    let bucket7to85 = 0;
    let bucket85to10 = 0;

    for (const sub of submissions) {
      const score = toTenPointScale(sub);
      if (score < 5) bucket0to5++;
      else if (score < 7) bucket5to7++;
      else if (score < 8.5) bucket7to85++;
      else bucket85to10++;
    }

    const scoreDistribution = [
      { label: '0-5', count: bucket0to5 },
      { label: '5-7', count: bucket5to7 },
      { label: '7-8.5', count: bucket7to85 },
      { label: '8.5-10', count: bucket85to10 },
    ];

    // Lấy điểm trung bình 5 bài kiểm tra gần nhất
    const recentQuizScores = quizzes.slice(0, 5).map((q) => {
      const qSubs = submissions.filter((s) => s.quizId === q.id);
      const qAvg =
        qSubs.length > 0
          ? Number(
              (
                qSubs.reduce((acc, s) => acc + toTenPointScale(s), 0) /
                qSubs.length
              ).toFixed(1),
            )
          : 0;
      return {
        id: q.id,
        title: q.title,
        avgScore: qAvg,
        totalAttempts: qSubs.length,
      };
    });

    return {
      totalStudents,
      activeStudents,
      inactiveStudents,
      quizCount,
      completionRate,
      avgScore,
      scoreDistribution,
      recentQuizScores,
    };
  }

  async createClass(teacherId: string, dto: CreateClassDto) {
    const teacher = await this.userRepo.findOneBy({ id: teacherId });
    if (!teacher || teacher.role !== 'TEACHER') {
      throw new ForbiddenException('Chỉ giáo viên mới được tạo lớp học');
    }

    let inviteCode = this.generateInviteCode(dto.subject);
    while (await this.classRepo.findOneBy({ inviteCode })) {
      inviteCode = this.generateInviteCode(dto.subject);
    }

    const newClass = this.classRepo.create({
      id: createId('class'),
      name: dto.name,
      description: dto.description || '',
      subject: dto.subject || 'Tổng hợp',
      inviteCode,
      teacherId: teacher.id,
      isPrivate: dto.isPrivate ?? false,
    });

    return await this.classRepo.save(newClass);
  }

  async joinClass(studentId: string, dto: JoinClassDto) {
    const student = await this.userRepo.findOne({
      where: { id: studentId },
      relations: { classes: true },
    });

    if (!student || student.role !== 'STUDENT') {
      throw new ForbiddenException('Chỉ học sinh mới được tham gia lớp học');
    }

    const classToJoin = await this.classRepo.findOne({
      where: { inviteCode: dto.inviteCode.toUpperCase() },
      relations: { students: true },
    });

    // A 1-1 class belongs to one student. Its code must not let anyone else in.
    if (!classToJoin || classToJoin.isPrivate) {
      throw new NotFoundException('Mã lớp học không hợp lệ');
    }

    if (classToJoin.students.some((s) => s.id === student.id)) {
      throw new BadRequestException('Bạn đã tham gia lớp học này rồi');
    }

    if (!(await addToRelation(this.classRepo, 'students', classToJoin.id, student.id))) {
      throw new BadRequestException('Bạn đã tham gia lớp học này rồi');
    }

    return {
      success: true,
      classId: classToJoin.id,
      className: classToJoin.name,
    };
  }

  async getClassesForTeacher(teacherId: string) {
    // 1. Get real group classrooms (non-private)
    const groupClasses = await this.classRepo.find({
      where: { teacherId, isPrivate: false },
      order: { createdAt: 'DESC' },
      relations: { students: true },
    });

    // 2. Get private 1-on-1 tutoring classes from teacher_student_profiles (supporting both manual/external and linked students)
    const teacherProfiles = await this.teacherStudentRepo.find({
      where: { teacherId },
      relations: { studentAccount: true },
      order: { createdAt: 'DESC' },
    });

    // Compute real statistics for each group class and map students to canonical profile IDs (STRICTLY READ-ONLY)
    const groupClassesWithStats = await Promise.all(
      groupClasses.map(async (c) => {
        const stats = await this.calculateClassStats(c.id, c.students || []);
        const mappedStudents = (c.students || []).map((s) => {
          const foundProfile = teacherProfiles.find(
            (tp) => tp.studentAccountId === s.id || tp.id === s.id,
          );
          return {
            id: foundProfile ? foundProfile.id : s.id,
            studentProfileId: foundProfile ? foundProfile.id : null,
            userId: s.id,
            studentAccountId: s.id,
            name: s.name,
            email: s.email,
            avatar: s.avatar || foundProfile?.avatar || foundProfile?.studentAccount?.avatar || null,
          };
        });
        return {
          ...c,
          students: mappedStudents as any,
          stats,
        };
      }),
    );

    // Build unified unique students for 1-1 private classes from active teacherProfiles (STRICTLY READ-ONLY)
    const uniqueStudentsMap = new Map<
      string,
      {
        id: string;
        studentProfileId: string;
        userId?: string | null;
        studentAccountId?: string | null;
        name: string;
        email?: string;
        avatar?: string | null;
        isExternal: boolean;
        isActive: boolean;
      }
    >();

    for (const p of teacherProfiles) {
      uniqueStudentsMap.set(p.id, {
        id: p.id, // Canonical teacher_student_profiles.id
        studentProfileId: p.id,
        userId: p.studentAccountId || null,
        studentAccountId: p.studentAccountId || null,
        name: p.fullName,
        email: p.email || p.studentAccount?.email || undefined,
        avatar: p.avatar || p.studentAccount?.avatar || null,
        isExternal: !p.studentAccountId,
        isActive: p.status === 'ACTIVE',
      });
    }

    const privateClasses = await Promise.all(
      Array.from(uniqueStudentsMap.values()).map(async (student) => {
        // Support backward-compatible private class IDs (e.g. private-user-1791052675402)
        const legacyClassId = student.userId ? `private-${student.userId}` : null;
        const profileClassId = `private-${student.id}`;

        let privateClass = legacyClassId
          ? await this.classRepo.findOne({
              where: { id: legacyClassId },
              relations: { students: true },
            })
          : null;

        if (!privateClass) {
          privateClass = await this.classRepo.findOne({
            where: { id: profileClassId },
            relations: { students: true },
          });
        }

        const classId = privateClass ? privateClass.id : (legacyClassId || profileClassId);

        const rawCode = `PV${student.id.replace(/\D/g, '').slice(-4)}${Math.floor(1000 + Math.random() * 9000)}`;
        const resolvedClass = privateClass || {
          id: classId,
          name: `Kèm 1-1: ${student.name}`,
          subject: 'Gia sư cá nhân',
          description: 'Lớp học riêng 1 kèm 1',
          inviteCode: rawCode,
          teacherId,
          isPrivate: true,
          students: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        const stats = await this.calculateClassStats(classId, [{
          id: student.id,
          isActive: student.isActive,
        } as any], teacherId);

        return {
          ...resolvedClass,
          students: [{
            id: student.id, // Consistent teacher_student_profiles.id
            studentProfileId: student.id,
            userId: student.userId || null,
            studentAccountId: student.studentAccountId || null,
            name: student.name,
            email: student.email,
            avatar: student.avatar || null,
          } as any],
          stats,
        };
      }),
    );

    // 3. Merge: group classes first, then private
    return [...groupClassesWithStats, ...privateClasses];
  }

  async getClassesForStudent(studentId: string) {
    const student = await this.userRepo.findOne({
      where: { id: studentId },
      relations: { classes: { teacher: true, students: true }, teachers: true },
    });

    if (!student) return [];

    // A 1-1 relationship may already have a real class: a private one created
    // with its first lesson, or, in older installations, a normal class named
    // "Kèm 1-1: …". Keep that real class (it can own lessons and materials),
    // but do not also render the virtual private class.
    const privateTeacherIds = new Set<string>();
    const normalClasses = (student.classes || []).map((c) => {
      const isLegacyPrivate = !c.isPrivate
        && /^Kèm 1-1\s*:/i.test(c.name || '')
        && Boolean(c.teacherId || c.teacher?.id);

      if (c.isPrivate || isLegacyPrivate) privateTeacherIds.add(c.teacherId || c.teacher!.id);
      return {
        ...c,
        // Lớp 1-1 được đặt theo tên học sinh để giáo viên phân biệt; học sinh cần thấy tên giáo viên
        name: c.isPrivate && c.teacher ? `Kèm 1-1: ${c.teacher.name}` : c.name,
        teacher: toPublicTeacher(c.teacher as UserEntity),
        students: (c.students || []).map((s) => toClassmate(s as UserEntity)),
        isPrivate: Boolean(c.isPrivate || isLegacyPrivate),
      };
    });

    const privateClasses = (student.teachers || [])
      .filter((t) => !privateTeacherIds.has(t.id))
      .map((t) => ({
      id: `private-${t.id}`,
      name: `Kèm 1-1: ${t.name}`,
      subject: 'Gia sư cá nhân',
      description: 'Lớp học riêng 1 kèm 1',
      inviteCode: '',
      teacherId: t.id,
      teacher: toPublicTeacher(t as UserEntity),
      createdAt: student.createdAt,
      updatedAt: student.updatedAt,
      isPrivate: true,
      }));

    return [...normalClasses, ...privateClasses].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async getClassDetails(classId: string, userId: string) {
    const isPrivateRequest = classId.startsWith('private-');
    let classDetails = await this.classRepo.findOne({
      where: { id: classId },
      relations: { students: true, teacher: true },
    });

    if (!classDetails && isPrivateRequest) {
      const targetId = classId.replace('private-', '');
      // Check if targetId is an alternate ID (e.g. classId is private-ts-... but DB class is private-user-... or vice versa)
      const profile = await this.teacherStudentRepo.findOne({
        where: [{ id: targetId }, { studentAccountId: targetId }],
      });
      if (profile?.studentAccountId) {
        classDetails = await this.classRepo.findOne({
          where: { id: `private-${profile.studentAccountId}` },
          relations: { students: true, teacher: true },
        });
      }
    }

    if (classDetails) {
      const isTeacher = classDetails.teacherId === userId;
      const isStudent = (classDetails.students || []).some((s) => s.id === userId);

      // Check if current user is student linked to this private class
      let isLinkedPrivateStudent = false;
      if (classDetails.isPrivate && !isTeacher && !isStudent) {
        const targetId = classId.startsWith('private-') ? classId.replace('private-', '') : null;
        if (targetId === userId) {
          isLinkedPrivateStudent = true;
        } else {
          const profile = await this.teacherStudentRepo.findOne({
            where: { teacherId: classDetails.teacherId, studentAccountId: userId },
          });
          if (profile) isLinkedPrivateStudent = true;
        }
      }

      if (!isTeacher && !isStudent && !isLinkedPrivateStudent) {
        throw new ForbiddenException('Bạn không có quyền truy cập lớp học này');
      }

      if (classDetails.isPrivate) {
        const targetId = classId.startsWith('private-') ? classId.replace('private-', '') : null;
        const enrolledStudent = classDetails.students?.[0];

        const profile = await this.teacherStudentRepo.findOne({
          where: [
            ...(targetId ? [{ teacherId: classDetails.teacherId, id: targetId }, { teacherId: classDetails.teacherId, studentAccountId: targetId }] : []),
            ...(enrolledStudent ? [{ teacherId: classDetails.teacherId, id: enrolledStudent.id }, { teacherId: classDetails.teacherId, studentAccountId: enrolledStudent.id }] : []),
          ],
          relations: { studentAccount: true },
        });

        const resolvedStudent = profile
          ? {
              id: profile.id,
              studentProfileId: profile.id,
              userId: profile.studentAccountId || null,
              studentAccountId: profile.studentAccountId || null,
              name: profile.fullName,
              email: profile.email || profile.studentAccount?.email || '',
              avatar: profile.avatar || profile.studentAccount?.avatar || null,
              phone: profile.phone || '',
              school: profile.school || '',
              isActive: profile.status === 'ACTIVE',
              isExternal: !profile.studentAccountId,
              createdAt: profile.createdAt,
              updatedAt: profile.updatedAt,
            }
          : (enrolledStudent || null);

        const studentsList = resolvedStudent ? [resolvedStudent] : [];
        const stats = await this.calculateClassStats(classDetails.id, studentsList as any, classDetails.teacherId);

        return {
          ...classDetails,
          name: !isTeacher && classDetails.teacher ? `Kèm 1-1: ${classDetails.teacher.name}` : classDetails.name,
          teacher: toPublicTeacher(classDetails.teacher as UserEntity),
          students: studentsList as any,
          stats,
        };
      }

      const stats = await this.calculateClassStats(classId, classDetails.students || []);
      return {
        ...classDetails,
        teacher: toPublicTeacher(classDetails.teacher as UserEntity),
        students: (isTeacher
          ? classDetails.students || []
          : (classDetails.students || []).map((s) => toClassmate(s as UserEntity))) as any[],
        stats,
      };
    }

    // Virtual private 1-1 class handling (strictly in-memory, read-only)
    if (isPrivateRequest) {
      const targetId = classId.replace('private-', '');

      // Check if current user is teacher with this student
      const profile = await this.teacherStudentRepo.findOne({
        where: [
          { teacherId: userId, id: targetId },
          { teacherId: userId, studentAccountId: targetId },
        ],
        relations: { studentAccount: true },
      });

      if (profile) {
        const teacher = await this.userRepo.findOneBy({ id: userId });
        const resolvedStudent = {
          id: profile.id,
          studentProfileId: profile.id,
          userId: profile.studentAccountId || null,
          studentAccountId: profile.studentAccountId || null,
          name: profile.fullName,
          email: profile.email || profile.studentAccount?.email || '',
          avatar: profile.avatar || profile.studentAccount?.avatar || null,
          phone: profile.phone || '',
          school: profile.school || '',
          isActive: profile.status === 'ACTIVE',
          isExternal: !profile.studentAccountId,
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
        };

        const stats = await this.calculateClassStats(classId, [resolvedStudent as any], userId);

        return {
          id: classId,
          name: `Kèm 1-1: ${profile.fullName}`,
          subject: 'Gia sư cá nhân',
          description: 'Lớp học riêng 1 kèm 1',
          inviteCode: '',
          teacherId: userId,
          teacher: toPublicTeacher(teacher),
          isPrivate: true,
          students: [resolvedStudent] as any,
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
          stats,
        };
      }

      // Check if current user is student with this teacher
      const studentProfile = await this.teacherStudentRepo.findOne({
        where: { teacherId: targetId, studentAccountId: userId },
      });
      const studentUser = await this.userRepo.findOne({
        where: { id: userId },
        relations: { teachers: true },
      });
      const teacherUser = studentUser?.teachers?.find((t) => t.id === targetId) || (studentProfile ? await this.userRepo.findOneBy({ id: targetId }) : null);

      if (teacherUser && studentUser) {
        return {
          id: classId,
          name: `Kèm 1-1: ${teacherUser.name}`,
          subject: 'Gia sư cá nhân',
          description: 'Lớp học riêng 1 kèm 1',
          inviteCode: '',
          teacherId: teacherUser.id,
          teacher: toPublicTeacher(teacherUser as UserEntity),
          isPrivate: true,
          students: [studentUser],
          createdAt: studentUser.createdAt,
          updatedAt: studentUser.updatedAt,
          stats: {
            totalStudents: 1,
            activeStudents: 1,
            inactiveStudents: 0,
            quizCount: 0,
            completionRate: 0,
            avgScore: 0,
            scoreDistribution: [],
            recentQuizScores: [],
          },
        };
      }

      // Check if another teacher owns this profile/student -> 403 Forbidden
      const otherProfile = await this.teacherStudentRepo.findOne({
        where: [{ id: targetId }, { studentAccountId: targetId }],
      });
      if (otherProfile && otherProfile.teacherId !== userId) {
        throw new ForbiddenException('Bạn không có quyền truy cập lớp học này');
      }

      throw new NotFoundException('Không tìm thấy lớp học');
    }

    throw new NotFoundException('Không tìm thấy lớp học');
  }

  async getClassStudents(classId: string, userId: string, search?: string, status?: string) {
    const classDetails = await this.getClassDetails(classId, userId);
    if (classDetails.teacherId !== userId) {
      throw new ForbiddenException('Chỉ giáo viên của lớp mới được xem danh sách này');
    }
    let list: any[] = classDetails.students || [];

    if (status === 'active') {
      list = list.filter((s) => s.isActive !== false);
    } else if (status === 'inactive') {
      list = list.filter((s) => s.isActive === false);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          (s.name && s.name.toLowerCase().includes(q)) ||
          (s.email && s.email.toLowerCase().includes(q)) ||
          (s.phone && s.phone.toLowerCase().includes(q)) ||
          (s.school && s.school.toLowerCase().includes(q)) ||
          (s.id && s.id.toLowerCase().includes(q)),
      );
    }

    const candidateIds = new Set<string>();
    for (const s of list) {
      if (s.id) candidateIds.add(s.id);
      if (s.studentAccountId) candidateIds.add(s.studentAccountId);
      if (s.userId) candidateIds.add(s.userId);
    }

    const studentIds = Array.from(candidateIds);
    let studentSubmissions: SubmissionEntity[] = [];
    if (studentIds.length > 0 && typeof this.submissionRepo?.find === 'function') {
      studentSubmissions = await this.submissionRepo.find({
        where: { studentId: In(studentIds) },
      });
      const ownQuizzes = await this.quizRepo.find({ where: { teacherId: userId }, select: { id: true } });
      const ownQuizIds = new Set(ownQuizzes.map((q) => q.id));
      studentSubmissions = studentSubmissions.filter((sub) => ownQuizIds.has(sub.quizId));
    }

    return list.map((s, index) => {
      const matchIds = new Set([s.id, s.studentAccountId, s.userId].filter(Boolean));
      const stuSubs = studentSubmissions.filter((sub) => matchIds.has(sub.studentId));
      const stuAvg =
        stuSubs.length > 0
          ? Number(
              (
                stuSubs.reduce((acc, sub) => acc + toTenPointScale(sub), 0) /
                stuSubs.length
              ).toFixed(1),
            )
          : null;
      return {
        stt: index + 1,
        id: s.id,
        name: s.name,
        email: s.email || '',
        username: s.email ? s.email.split('@')[0] : s.id,
        isActive: s.isActive !== false,
        status: s.isActive !== false ? 'ACTIVE' : 'INACTIVE',
        createdAt: s.createdAt,
        phone: s.phone || '',
        school: s.school || '',
        avatar: s.avatar || null,
        avgScore: stuAvg,
        submissionsCount: stuSubs.length,
      };
    });
  }

  async removeStudentFromClass(classId: string, studentId: string, teacherId: string) {
    if (classId.startsWith('private-')) {
      const executeInTransaction = async (work: (mgr: any) => Promise<any>) => {
        if (this.classRepo?.manager?.transaction) {
          return await this.classRepo.manager.transaction(work);
        }
        const fakeManager = {
          findOne: (entity: any, opts: any) => {
            if (entity === ClassEntity && this.classRepo) return this.classRepo.findOne(opts);
            if (entity === UserEntity && this.userRepo) return this.userRepo.findOne(opts);
            return null;
          },
          count: (entity: any, opts: any) => {
            if (entity === LessonEntity && this.lessonRepo) return this.lessonRepo.count(opts);
            if (entity === TuitionItemEntity && this.tuitionRepo) return this.tuitionRepo.count(opts);
            return 0;
          },
          save: (entity: any, data: any) => {
            if (entity === ClassEntity && this.classRepo) return this.classRepo.save(data);
            if (entity === UserEntity && this.userRepo) return this.userRepo.save(data);
            return data;
          },
          remove: (entity: any, data: any) => {
            if (entity === ClassEntity && this.classRepo) return this.classRepo.remove(data);
            return data;
          },
        };
        return await work(fakeManager);
      };

      // Trang lớp 1-1 gửi id hồ sơ, còn bảng thành viên lưu id tài khoản
      const profile = await this.teacherStudentRepo.findOne({ where: { id: studentId, teacherId } });
      const memberIds = [studentId, ...(profile?.studentAccountId ? [profile.studentAccountId] : [])];

      return await executeInTransaction(async (manager) => {
        const privateClass = await manager.findOne(ClassEntity, {
          where: { id: classId },
          relations: { students: true },
        });

        if (privateClass) {
          if (privateClass.teacherId !== teacherId) {
            throw new ForbiddenException('Chỉ giáo viên của lớp mới được xóa học sinh');
          }

          // Kiểm tra xem lớp 1-1 này có lịch sử buổi học hoặc học phí không
          const [lessonCount, tuitionCount, quizCount] = await Promise.all([
            manager.count(LessonEntity, { where: { classId } }),
            manager.count(TuitionItemEntity, { where: { classId } }),
            this.quizRepo.count({ where: { classId } }),
          ]);

          const hasHistory = lessonCount > 0 || tuitionCount > 0 || quizCount > 0;
          if (hasHistory) {
            // Không xóa class nếu có lịch sử, chỉ gỡ quan hệ sinh viên trong class_students
            privateClass.students = (privateClass.students || []).filter((s: UserEntity) => !memberIds.includes(s.id));
            await manager.save(ClassEntity, privateClass);
          } else {
            // Xóa sạch membership và xóa lớp private rỗng khỏi DB
            privateClass.students = [];
            await manager.save(ClassEntity, privateClass);
            await manager.remove(ClassEntity, privateClass);
          }
        }

        // Đồng bộ gỡ khỏi bảng join legacy teacher_students
        const teacher = await manager.findOne(UserEntity, {
          where: { id: teacherId },
          relations: { students: true },
        });
        if (teacher && teacher.students) {
          teacher.students = teacher.students.filter((s: UserEntity) => !memberIds.includes(s.id));
          await manager.save(UserEntity, teacher);
        }

        return { success: true };
      });
    }

    const classDetails = await this.classRepo.findOne({
      where: { id: classId },
      relations: { students: true },
    });

    if (!classDetails) throw new NotFoundException('Không tìm thấy lớp học');
    if (classDetails.teacherId !== teacherId) {
      throw new ForbiddenException('Chỉ giáo viên của lớp mới được xóa học sinh');
    }

    await removeFromRelation(this.classRepo, 'students', classDetails.id, studentId);
    return { success: true };
  }

  async importStudents(
    classId: string,
    teacherId: string,
    fileBuffer?: Buffer,
    rawRows?: any[],
  ): Promise<ImportStudentResult> {
    if (classId.startsWith('private-')) {
      throw new BadRequestException('Không hỗ trợ import học sinh vào lớp học kèm 1-1');
    }

    const classDetails = await this.classRepo.findOne({
      where: { id: classId },
      relations: { students: true },
    });

    if (!classDetails) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }

    if (classDetails.teacherId !== teacherId) {
      throw new ForbiddenException('Bạn không có quyền import học sinh vào lớp này');
    }

    let parsedRows: { name: string; email: string; username?: string; phone?: string; school?: string }[] = [];

    if (fileBuffer) {
      const rawData = await readFirstSheet(fileBuffer);

      if (rawData.length <= 1) {
        throw new BadRequestException('File Excel rỗng hoặc chỉ có dòng tiêu đề');
      }

      const headerRow = (rawData[0] || []).map((h: any) => String(h || '').trim().toLowerCase());

      // Xác định chỉ số cột
      let nameIndex = headerRow.findIndex((h: string) =>
        ['full name', 'fullname', 'họ và tên', 'họ tên', 'tên', 'name'].includes(h),
      );
      let emailIndex = headerRow.findIndex((h: string) => ['email', 'thư điện tử', 'e-mail'].includes(h));
      let usernameIndex = headerRow.findIndex((h: string) =>
        ['username', 'tài khoản', 'mssv', 'mã học sinh', 'ma hs'].includes(h),
      );

      if (nameIndex === -1 && emailIndex === -1) {
        // Fallback default: column 0 = Name, column 1 = Email, column 2 = Username
        nameIndex = 0;
        emailIndex = 1;
        usernameIndex = 2;
      } else if (nameIndex === -1 || emailIndex === -1) {
        throw new BadRequestException('File Excel phải có ít nhất 2 cột: Họ tên và Email');
      }

      for (let i = 1; i < rawData.length; i++) {
        const row = rawData[i];
        if (!row || row.length === 0 || row.every((c: any) => c === undefined || c === null || String(c).trim() === '')) {
          continue; // bỏ qua dòng trống
        }

        const name = row[nameIndex] !== undefined ? String(row[nameIndex]).trim() : '';
        const email = row[emailIndex] !== undefined ? String(row[emailIndex]).trim().toLowerCase() : '';
        const username =
          usernameIndex !== -1 && row[usernameIndex] !== undefined ? String(row[usernameIndex]).trim() : '';

        parsedRows.push({ name, email, username });
      }
    } else if (rawRows && Array.isArray(rawRows)) {
      parsedRows = rawRows;
    } else {
      throw new BadRequestException('Vui lòng upload file Excel hoặc cung cấp dữ liệu học sinh');
    }

    if (parsedRows.length === 0) {
      throw new BadRequestException('Không tìm thấy dữ liệu học sinh hợp lệ nào trong file');
    }

    const errors: ImportStudentError[] = [];
    const seenEmailsInFile = new Set<string>();
    const existingClassEmails = new Set(classDetails.students.map((s) => s.email.toLowerCase()));

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const studentsToAdd: UserEntity[] = [];
    let skippedCount = 0;
    let successCount = 0;
    let profileOnlyCount = 0;

    for (let idx = 0; idx < parsedRows.length; idx++) {
      const rowNum = idx + 2; // header là dòng 1
      const item = parsedRows[idx];
      const name = item.name ? item.name.trim() : '';
      const email = item.email ? item.email.trim().toLowerCase() : '';

      if (!name || !email) {
        errors.push({
          row: rowNum,
          name,
          email,
          message: 'Họ tên và Email là bắt buộc',
        });
        continue;
      }

      if (!emailRegex.test(email)) {
        errors.push({
          row: rowNum,
          name,
          email,
          message: 'Định dạng Email không hợp lệ',
        });
        continue;
      }

      if (seenEmailsInFile.has(email)) {
        errors.push({
          row: rowNum,
          name,
          email,
          message: `Email "${email}" bị trùng lặp trong chính file Excel`,
        });
        continue;
      }
      seenEmailsInFile.add(email);

      if (existingClassEmails.has(email)) {
        skippedCount++;
        errors.push({
          row: rowNum,
          name,
          email,
          message: `Học sinh đã có trong lớp học này (Bỏ qua)`,
        });
        continue;
      }

      // Kiểm tra học sinh trong hệ thống
      let student = await this.userRepo.findOneBy({ email });
      if (!student) {
        // NGHIỆP VỤ EXTERNAL STUDENT:
        // TUYỆT ĐỐI KHÔNG tạo User giả, KHÔNG tạo password mặc định "123456".
        // Tạo hồ sơ TeacherStudent với studentAccountId = null.
        const teacherStudent = await this.findProfileForImport(teacherId, name, email);
        if (teacherStudent) {
          if (!teacherStudent.email) {
            teacherStudent.email = email;
            await this.teacherStudentRepo.save(teacherStudent);
          }
        } else {
          const newProfile = this.teacherStudentRepo.create({
            id: createId('ts'),
            teacherId,
            fullName: name,
            email,
            phone: item.phone || null,
            school: item.school || null,
            note: `Imported từ Excel lớp ${classDetails.name}`,
            status: 'ACTIVE',
            studentAccountId: null,
          });
          await this.teacherStudentRepo.save(newProfile);
        }
        profileOnlyCount++;
        successCount++;
      } else {
        if (student.role === 'STUDENT') {
          // Học sinh có tài khoản: liên kết hoặc bảo đảm hồ sơ TeacherStudent tồn tại
          let teacherStudent = await this.teacherStudentRepo.findOne({
            where: {
              teacherId,
              studentAccountId: student.id,
            },
          });
          if (!teacherStudent) {
            teacherStudent = this.teacherStudentRepo.create({
              id: `ts-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              teacherId,
              fullName: student.name || name,
              phone: student.phone || item.phone || null,
              school: student.school || item.school || null,
              note: `Imported từ Excel lớp ${classDetails.name}`,
              status: 'ACTIVE',
              studentAccountId: student.id,
            });
            await this.teacherStudentRepo.save(teacherStudent);
          }
          studentsToAdd.push(student);
          existingClassEmails.add(email);
          successCount++;
        } else {
          errors.push({
            row: rowNum,
            name,
            email,
            message: `Tài khoản với email "${email}" không phải học sinh (Role: ${student.role})`,
          });
        }
      }
    }

    for (const student of studentsToAdd) {
      await addToRelation(this.classRepo, 'students', classDetails.id, student.id);
    }

    return {
      successCount,
      profileOnlyCount,
      skippedCount,
      errorCount: errors.length - skippedCount,
      totalRows: parsedRows.length,
      errors,
    };
  }

  /**
   * Hồ sơ có sẵn ứng với một dòng Excel: ưu tiên trùng email. Chỉ nhận theo tên khi hồ sơ đó chưa có
   * email nào, để hai học sinh trùng tên không bị gộp làm một.
   */
  private async findProfileForImport(teacherId: string, name: string, email: string) {
    const byEmail = await this.teacherStudentRepo.findOne({ where: { teacherId, email } });
    if (byEmail) return byEmail;

    const sameName = await this.teacherStudentRepo.find({ where: { teacherId, fullName: name } });
    return sameName.find((profile) => {
      if (profile.email || profile.studentAccountId) return false;
      // Các lần import trước chỉ ghi email vào ghi chú
      const importedEmail = /\(Email: ([^)]+)\)/.exec(profile.note || '')?.[1];
      return !importedEmail || importedEmail.toLowerCase() === email;
    });
  }

  async exportStudents(classId: string, userId: string): Promise<{ filename: string; buffer: Buffer }> {
    let students: Pick<UserEntity, 'id' | 'name' | 'email' | 'isActive' | 'createdAt' | 'phone' | 'school'>[] = [];
    let className = '';

    if (classId.startsWith('private-')) {
      const classDetails = await this.getClassDetails(classId, userId);
      if (classDetails.teacherId !== userId) {
        throw new ForbiddenException('Bạn không có quyền export học sinh của lớp này');
      }
      students = classDetails.students;
      className = `Kem_1_1_${students[0]?.name ?? ''}`;
    } else {
      const classDetails = await this.classRepo.findOne({
        where: { id: classId },
        relations: { students: true },
      });

      if (!classDetails) {
        throw new NotFoundException('Không tìm thấy lớp học');
      }

      if (classDetails.teacherId !== userId) {
        throw new ForbiddenException('Bạn không có quyền export học sinh của lớp này');
      }

      students = classDetails.students || [];
      className = classDetails.name;
    }

    const headers = [
      'STT',
      'Họ và tên',
      'Email',
      'Tài khoản/MSSV',
      'Trạng thái',
      'Ngày tham gia',
      'Số điện thoại',
      'Trường học',
    ];

    const dataRows = students.map((s, idx) => [
      idx + 1,
      s.name,
      s.email,
      s.email ? s.email.split('@')[0] : s.id,
      s.isActive !== false ? 'Đang hoạt động' : 'Chưa kích hoạt',
      s.createdAt ? new Date(s.createdAt).toLocaleDateString('vi-VN') : '',
      s.phone || '',
      s.school || '',
    ]);

    // Định dạng độ rộng cột
    const columnWidths = [6, 25, 30, 20, 18, 16, 16, 25];
    const buffer = await writeSheet('Học sinh', [headers, ...dataRows], columnWidths);
    const safeName = className.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_');

    return {
      filename: `Danh_sach_hoc_sinh_${safeName}.xlsx`,
      buffer,
    };
  }
}
