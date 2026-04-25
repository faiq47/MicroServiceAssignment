import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany } from 'typeorm';
import { UserRole } from './enums';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id;

  @Column({ type: 'varchar' })
  name;

  @Column({ type: 'varchar', unique: true })
  email;

  @Column({ type: 'varchar', default: UserRole.EMPLOYEE })
  role;

  @Column({ type: 'varchar', nullable: true, unique: true })
  hcmEmployeeId;

  @Column({ type: 'varchar', nullable: true })
  hcmLocationId;

  @Column({ type: 'float', default: 0 })
  leaveBalance;

  @CreateDateColumn()
  createdAt;

  @OneToMany(() => TimeOffRequest, (request) => request.employee)
  requests;
}

import { TimeOffRequest } from './time-off-request.entity';
