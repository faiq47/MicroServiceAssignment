import { Controller, Post, Patch, Dependencies, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { TimeOffService } from './time-off.service';

@Controller({ path: 'time-off-requests', scope: Scope.REQUEST })
@Dependencies(TimeOffService, REQUEST)
export class TimeOffController {
  constructor(timeOffService, request) {
    this.timeOffService = timeOffService;
    this.request = request;
  }

  @Post()
  createRequest() {
    const { employeeId, startDate, endDate, reason } = this.request.body;
    return this.timeOffService.createRequest(employeeId, startDate, endDate, reason);
  }

  @Patch(':id/review')
  reviewRequest() {
    const { action, reviewedById } = this.request.body;
    return this.timeOffService.reviewRequest(
      Number(this.request.params.id),
      action,
      reviewedById,
    );
  }
}
