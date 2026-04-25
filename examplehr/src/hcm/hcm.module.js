import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { User } from '../entities/user.entity';
import { HcmService } from './hcm.service';
import { HcmController } from './hcm.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    HttpModule,
  ],
  providers: [HcmService],
  controllers: [HcmController],
  exports: [HcmService],
})
export class HcmModule {}
