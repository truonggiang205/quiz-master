import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import crypto from 'crypto';
import { ClassEntity } from '../../../entities/class.entity.js';
import { UserEntity } from '../../../entities/user.entity.js';
import { TeacherStudentEntity } from '../../students/entities/teacher-student.entity.js';

export interface StudentProfileRepos {
  teacherStudentRepo?: Repository<TeacherStudentEntity>;
  userRepo?: Repository<UserEntity>;
}

/** Tìm hồ sơ học sinh của giáo viên theo id hồ sơ hoặc id tài khoản. */
export async function findStudentProfile(
  teacherStudentRepo: Repository<TeacherStudentEntity> | undefined,
  teacherId: string,
  rawStudentId: string,
): Promise<TeacherStudentEntity | null> {
  if (!teacherStudentRepo) return null;
  return teacherStudentRepo.findOne({
    where: [
      { id: rawStudentId, teacherId },
      { studentAccountId: rawStudentId, teacherId },
    ],
    relations: { studentAccount: true },
  });
}

/**
 * Phân giải một ID học sinh bất kỳ (profile id hoặc studentAccountId) sang
 * hồ sơ chuẩn TeacherStudentEntity có teacherId trùng khớp.
 * Nếu là học sinh từ lớp học có tài khoản UserEntity nhưng chưa có hồ sơ TeacherStudent,
 * tự động tạo hồ sơ đồng bộ an toàn để thỏa mãn foreign key constraint.
 */
export async function resolveStudentProfile(
  { teacherStudentRepo, userRepo }: StudentProfileRepos,
  teacherId: string,
  rawStudentId: string,
  classEntity?: ClassEntity | null,
): Promise<TeacherStudentEntity> {
  if (!teacherStudentRepo) {
    throw new BadRequestException('Hệ thống quản lý học sinh không khả dụng');
  }

  // 1. Tra cứu trực tiếp theo profile id hoặc studentAccountId thuộc về giáo viên hiện tại
  const existing = await findStudentProfile(teacherStudentRepo, teacherId, rawStudentId);
  if (existing) return existing;

  // 2. Nếu chưa có hồ sơ TeacherStudent, kiểm tra xem rawStudentId có phải là UserEntity
  // thuộc về lớp học của giáo viên hoặc danh sách học sinh của giáo viên không
  if (userRepo) {
    const studentUser = await userRepo.findOne({ where: { id: rawStudentId } });
    if (studentUser) {
      const isClassStudent = classEntity?.students?.some((s) => s.id === studentUser.id);
      const teacher = await userRepo.findOne({
        where: { id: teacherId },
        relations: { students: true },
      });
      const isTeacherStudent = teacher?.students?.some((s) => s.id === studentUser.id);

      if (isClassStudent || isTeacherStudent) {
        // Tạo hồ sơ tự động để đảm bảo tồn tại bản ghi trong teacher_student_profiles
        const profile = teacherStudentRepo.create({
          id: `ts-${Date.now()}-${studentUser.id.slice(-6)}-${crypto.randomBytes(3).toString('hex')}`,
          teacherId,
          studentAccountId: studentUser.id,
          fullName: studentUser.name,
          email: studentUser.email,
          phone: studentUser.phone || null,
          school: studentUser.school || null,
          avatar: studentUser.avatar || null,
          status: studentUser.isActive !== false ? 'ACTIVE' : 'INACTIVE',
          note: classEntity ? `Tự động tạo từ lớp ${classEntity.name}` : 'Tự động tạo từ tài khoản học sinh',
        });
        return await teacherStudentRepo.save(profile);
      }
    }
  }

  // 3. Nếu không tìm thấy hoặc không thuộc sở hữu giáo viên hiện tại, báo lỗi 400 rõ ràng
  throw new BadRequestException('Học sinh không tồn tại trong hồ sơ học sinh của giáo viên');
}
