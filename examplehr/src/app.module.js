import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { User } from './entities/user.entity';
import { TimeOffRequest } from './entities/time-off-request.entity';
import { HcmModule } from './hcm/hcm.module';
import { TimeOffModule } from './time-off/time-off.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: process.env.DB_PATH || 'examplehr.sqlite',
      entities: [User, TimeOffRequest],
      synchronize: true,
    }),
    ScheduleModule.forRoot(),
    HcmModule,
    TimeOffModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
