import type { Repository } from 'typeorm';
import type { UserEntity } from '../../../entities/user.entity.js';
import type { TeacherStudentEntity } from '../../students/entities/teacher-student.entity.js';

/**
 * Finds a student by profile id or account id, but only among this teacher's
 * own students. Returns null for anyone else, so a guessed `private-<id>` can
 * never attach a stranger to a class.
 */
export async function findOwnStudent(
  teacherId: string,
  studentId: string,
  userRepo: Repository<UserEntity>,
  profileRepo?: Repository<TeacherStudentEntity>,
): Promise<{ name: string; account: UserEntity | null } | null> {
  const profile = await profileRepo?.findOne({
    where: [{ id: studentId, teacherId }, { studentAccountId: studentId, teacherId }],
  });
  if (profile) {
    const account = profile.studentAccountId
      ? await userRepo.findOne({ where: { id: profile.studentAccountId } })
      : null;
    return { name: profile.fullName, account };
  }

  // Relationships created before teacher_student_profiles exist only in the join table.
  const teacher = await userRepo.findOne({ where: { id: teacherId }, relations: { students: true } });
  const account = teacher?.students?.find((student) => student.id === studentId);
  return account ? { name: account.name, account } : null;
}
