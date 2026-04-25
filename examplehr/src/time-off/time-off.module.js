import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { TimeOffRequest } from '../entities/time-off-request.entity';
import { HcmModule } from '../hcm/hcm.module';
import { TimeOffService } from './time-off.service';
import { TimeOffController } from './time-off.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User, TimeOffRequest]), HcmModule],
  providers: [TimeOffService],
  controllers: [TimeOffController],
})
export class TimeOffModule {}
