import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';
import { RequestStatus } from './enums';

@Entity('time_off_requests')
export class TimeOffRequest {
  @PrimaryGeneratedColumn()
  id;

  @Column({ type: 'date' })
  startDate;

  @Column({ type: 'date' })
  endDate;

  @Column({ type: 'text', nullable: true })
  reason;

  @Column({ type: 'varchar', default: RequestStatus.PENDING })
  status;

  @Column({ type: 'datetime', nullable: true })
  reviewedAt;

  @CreateDateColumn()
  createdAt;

  @ManyToOne(() => User, (user) => user.requests, { nullable: false })
  @JoinColumn({ name: 'employeeId' })
  employee;

  @Column({ type: 'int' })
  employeeId;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewedById' })
  reviewedBy;

  @Column({ type: 'int', nullable: true })
  reviewedById;
}
