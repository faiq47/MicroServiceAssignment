import { Controller, Post, Get, Dependencies, HttpCode, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { HcmService } from './hcm.service';

@Controller({ path: 'hcm', scope: Scope.REQUEST })
@Dependencies(HcmService, REQUEST)
export class HcmController {
  constructor(hcmService, request) {
    this.hcmService = hcmService;
    this.request = request;
  }

  @Post('sync')
  @HttpCode(200)
  async triggerSync() {
    await this.hcmService.syncAll();
    return { message: 'HCM sync completed successfully' };
  }

  @Get('/employees/:id/leave-balance')
  getLeaveBalance() {
    return this.hcmService.getLeaveBalance(Number(this.request.params.id));
  }
}
