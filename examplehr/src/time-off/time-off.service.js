import { Injectable, Dependencies, BadRequestException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { TimeOffRequest } from '../entities/time-off-request.entity';
import { RequestStatus } from '../entities/enums';
import { HcmService } from '../hcm/hcm.service';

@Injectable()
@Dependencies(getRepositoryToken(User), getRepositoryToken(TimeOffRequest), HcmService)
export class TimeOffService {
  constructor(userRepository, timeOffRepository, hcmService) {
    this.userRepository = userRepository;
    this.timeOffRepository = timeOffRepository;
    this.hcmService = hcmService;
  }

  async createRequest(employeeId, startDate, endDate, reason) {
    const employee = await this.userRepository.findOneBy({ id: employeeId });
    if (!employee) {
      throw new NotFoundException(`Employee ${employeeId} not found`);
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new BadRequestException('Invalid date format. Use YYYY-MM-DD.');
    }
    if (end < start) {
      throw new BadRequestException('endDate must be on or after startDate');
    }

    const days = Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;

    if (employee.leaveBalance < days) {
      throw new BadRequestException(
        `Insufficient leave balance. Requested: ${days} day(s), available: ${employee.leaveBalance}`,
      );
    }

    const request = this.timeOffRepository.create({
      employeeId,
      startDate,
      endDate,
      reason: reason ?? null,
      status: RequestStatus.PENDING,
    });

    const saved = await this.timeOffRepository.save(request);

    return {
      id: saved.id,
      employeeId: saved.employeeId,
      startDate: saved.startDate,
      endDate: saved.endDate,
      days,
      reason: saved.reason,
      status: saved.status,
      createdAt: saved.createdAt,
    };
  }

  async reviewRequest(requestId, action, reviewedById) {
    if (!['approved', 'rejected'].includes(action)) {
      throw new BadRequestException("action must be 'approved' or 'rejected'");
    }

    const request = await this.timeOffRepository.findOne({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Time-off request ${requestId} not found`);
    }
    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException(`Request is already ${request.status}`);
    }

    if (action === RequestStatus.APPROVED) {
      const start = new Date(request.startDate);
      const end = new Date(request.endDate);
      const days = Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;

      const { leaveBalance } = await this.hcmService.getLeaveBalance(request.employeeId);

      if (leaveBalance < days) {
        throw new BadRequestException(
          `Insufficient balance in HCM. Requested: ${days} day(s), available: ${leaveBalance}`,
        );
      }

      await this.userRepository.decrement({ id: request.employeeId }, 'leaveBalance', days);
    }

    request.status = action;
    request.reviewedById = reviewedById ?? null;
    request.reviewedAt = new Date();
    const saved = await this.timeOffRepository.save(request);

    return {
      id: saved.id,
      employeeId: saved.employeeId,
      startDate: saved.startDate,
      endDate: saved.endDate,
      status: saved.status,
      reviewedById: saved.reviewedById,
      reviewedAt: saved.reviewedAt,
    };
  }
}
