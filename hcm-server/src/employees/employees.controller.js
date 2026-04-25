import { Controller, Get, Param, Dependencies } from '@nestjs/common';
import { EmployeesService } from './employees.service';

@Controller('employees')
@Dependencies(EmployeesService)
export class EmployeesController {
  constructor(employeesService) {
    this.employeesService = employeesService;
  }

  @Get()
  findAll() {
    return this.employeesService.findAll();
  }

  @Get(':employeeId')
  findOne(@Param('employeeId') employeeId) {
    return this.employeesService.findOne(employeeId);
  }
}
