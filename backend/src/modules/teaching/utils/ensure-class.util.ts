import type { Repository } from 'typeorm';
import type { ClassEntity } from '../../../entities/class.entity.js';
import type { UserEntity } from '../../../entities/user.entity.js';
import type { TeacherStudentEntity } from '../../students/entities/teacher-student.entity.js';
import { findOwnStudent } from './teacher-student.util.js';

interface EnsureClassRepos {
  classRepo: Repository<ClassEntity>;
  userRepo: Repository<UserEntity>;
  teacherStudentRepo?: Repository<TeacherStudentEntity>;
}

/** Loads a class. A one-to-one class (`private-<student id>`) is created the first time it is used. */
export async function ensureClass(
  { classRepo, userRepo, teacherStudentRepo }: EnsureClassRepos,
  teacherId: string,
  classId: string,
): Promise<ClassEntity | null> {
  let classEntity = await classRepo.findOne({
    where: { id: classId },
    relations: { students: true },
  });

  if (!classEntity && classId.startsWith('private-')) {
    const studentId = classId.replace('private-', '');
    const student = await findOwnStudent(teacherId, studentId, userRepo, teacherStudentRepo);

    if (student) {
      const rawCode = `PV${studentId.replace(/\D/g, '').slice(-4)}${Math.floor(1000 + Math.random() * 9000)}`;
      classEntity = classRepo.create({
        id: classId,
        name: `Kèm 1-1: ${student.name}`,
        subject: 'Gia sư cá nhân',
        description: 'Lớp học riêng 1 kèm 1',
        inviteCode: rawCode,
        isPrivate: true,
        teacherId,
        students: student.account ? [student.account] : [],
      });
      await classRepo.save(classEntity);
    }
  } else if (classEntity?.teacherId === teacherId && classId.startsWith('private-') && (!classEntity.students || classEntity.students.length === 0)) {
    const studentId = classId.replace('private-', '');
    const student = await findOwnStudent(teacherId, studentId, userRepo, teacherStudentRepo);
    if (student?.account) {
      classEntity.students = [student.account];
      await classRepo.save(classEntity);
    }
  }

  return classEntity;
}
