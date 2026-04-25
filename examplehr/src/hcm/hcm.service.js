import { Injectable, Dependencies, Logger, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { Cron, CronExpression } from '@nestjs/schedule';
import { firstValueFrom } from 'rxjs';
import { User } from '../entities/user.entity';
import { UserRole } from '../entities/enums';

@Injectable()
@Dependencies(getRepositoryToken(User), HttpService)
export class HcmService {
  constructor(userRepository, httpService) {
    this.userRepository = userRepository;
    this.httpService = httpService;
    this.logger = new Logger(HcmService.name);
    this.isSyncing = false;
  }

  async onApplicationBootstrap() {
    this.logger.log('Bootstrap: starting initial HCM sync');
    try {
      await this.syncAll();
    } catch (err) {
      this.logger.error(`Bootstrap HCM sync failed: ${err.message}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async handleCron() {
    this.logger.log('Cron: starting scheduled HCM sync');
    await this.syncAll();
  }

  async syncAll() {
    if (this.isSyncing) {
      this.logger.warn('Sync already in progress, skipping');
      return;
    }

    this.isSyncing = true;
    try {
      const hcmUrl = process.env.HCM_API_URL;
      if (!hcmUrl) {
        this.logger.warn('HCM_API_URL is not set, skipping sync');
        return;
      }

      const { data: employees } = await firstValueFrom(
        this.httpService.get(hcmUrl),
      );

      let created = 0;
      let updated = 0;

      for (const emp of employees) {
        const existed = await this.userRepository.findOneBy({
          hcmEmployeeId: String(emp.employeeId),
        });
        await this.upsertEmployee(emp);
        if (existed) {
          updated++;
        } else {
          created++;
        }
      }

      this.logger.log(`Sync complete: ${created} created, ${updated} updated`);
    } finally {
      this.isSyncing = false;
    }
  }

  async upsertEmployee(emp) {
    const record = {
      hcmEmployeeId: String(emp.employeeId),
      hcmLocationId: String(emp.locationId),
      name: emp.name,
      email: emp.email,
      leaveBalance: emp.leaveBalance ?? 0,
      role: this.mapRole(emp.role),
    };

    await this.userRepository.upsert(record, {
      conflictPaths: ['hcmEmployeeId'],
      skipUpdateIfNoValuesChanged: true,
    });
  }

  mapRole(hcmRole) {
    if ((hcmRole || '').toLowerCase() === 'manager') return UserRole.MANAGER;
    return UserRole.EMPLOYEE;
  }

  async getLeaveBalance(userId) {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) {
      throw new NotFoundException(`Employee ${userId} not found`);
    }

    const realtimeUrl = process.env.HCM_REALTIME_API_URL;
    if (realtimeUrl && user.hcmEmployeeId) {
      try {
        const { data } = await firstValueFrom(
          this.httpService.get(`${realtimeUrl}/${user.hcmEmployeeId}`),
        );
        if (data.leaveBalance !== undefined && data.leaveBalance !== user.leaveBalance) {
          this.logger.log(`Updating leaveBalance for employee ${userId} from HCM: ${user.leaveBalance} → ${data.leaveBalance}`);
          user.leaveBalance = data.leaveBalance;
          await this.userRepository.save(user);
        }
      } catch (err) {
        this.logger.warn(`HCM realtime fetch failed for employee ${userId}: ${err.message} — using cached value`);
      }
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      leaveBalance: user.leaveBalance,
      hcmEmployeeId: user.hcmEmployeeId,
      hcmLocationId: user.hcmLocationId,
    };
  }
}
