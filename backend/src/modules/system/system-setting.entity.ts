import { Entity, PrimaryColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity('system_settings')
export class SystemSettingEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  settingKey: string;

  @Column({ type: 'varchar', length: 255 })
  settingValue: string;

  @UpdateDateColumn()
  updatedAt: Date;
}
