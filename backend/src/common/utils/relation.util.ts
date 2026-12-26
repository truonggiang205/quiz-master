import { ObjectLiteral, Repository } from 'typeorm';

const isDuplicateEntry = (error: any) => (error?.driverError?.code ?? error?.code) === 'ER_DUP_ENTRY';

/**
 * Thêm một dòng vào bảng nối nhiều-nhiều. Khác với việc nạp cả danh sách, thêm phần tử rồi `save`,
 * cách này không xóa mất thành viên vừa được một request khác thêm vào cùng lúc.
 * Trả về false nếu quan hệ đã tồn tại.
 */
export async function addToRelation<T extends ObjectLiteral>(
  repo: Repository<T>,
  relation: keyof T & string,
  ownerId: string,
  memberId: string,
): Promise<boolean> {
  try {
    await repo.createQueryBuilder().relation(repo.target, relation).of(ownerId).add(memberId);
    return true;
  } catch (error) {
    if (isDuplicateEntry(error)) return false;
    throw error;
  }
}

/** Xóa một dòng khỏi bảng nối nhiều-nhiều, không đụng tới các thành viên khác. */
export async function removeFromRelation<T extends ObjectLiteral>(
  repo: Repository<T>,
  relation: keyof T & string,
  ownerId: string,
  memberId: string,
): Promise<void> {
  await repo.createQueryBuilder().relation(repo.target, relation).of(ownerId).remove(memberId);
}
