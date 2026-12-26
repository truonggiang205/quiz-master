/**
 * Điều kiện LIKE không phân biệt hoa thường và dấu ("nguyen" khớp "Nguyễn").
 * Phải ghi rõ collation vì mặc định của TiDB là utf8mb4_bin, tức so khớp chính xác từng byte.
 */
export function likeAny(columns: string[], parameter: string): string {
  return `(${columns.map((column) => `${column} COLLATE utf8mb4_unicode_ci LIKE :${parameter}`).join(' OR ')})`;
}
