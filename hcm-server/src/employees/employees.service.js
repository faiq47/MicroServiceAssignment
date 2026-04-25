import { Injectable, NotFoundException } from '@nestjs/common';

const EMPLOYEES = [
  {
    employeeId: 'EMP001',
    name: 'Alice Johnson',
    email: 'alice@example.com',
    locationId: 'LOC01',
    leaveBalance: 15,
    role: 'employee',
  },
  {
    employeeId: 'EMP002',
    name: 'Bob Smith',
    email: 'bob@example.com',
    locationId: 'LOC01',
    leaveBalance: 2,
    role: 'employee',
  },
  {
    employeeId: 'EMP003',
    name: 'Carol Williams',
    email: 'carol@example.com',
    locationId: 'LOC02',
    leaveBalance: 20,
    role: 'manager',
  },
  {
    employeeId: 'EMP004',
    name: 'David Brown',
    email: 'david@example.com',
    locationId: 'LOC02',
    leaveBalance: 8,
    role: 'employee',
  },
  {
    employeeId: 'EMP005',
    name: 'Eve Davis',
    email: 'eve@example.com',
    locationId: 'LOC03',
    leaveBalance: 12,
    role: 'employee',
  },
];

@Injectable()
export class EmployeesService {
  findAll() {
    return EMPLOYEES;
  }

  findOne(employeeId) {
    const employee = EMPLOYEES.find((e) => e.employeeId === employeeId);
    if (!employee) {
      throw new NotFoundException(`Employee ${employeeId} not found in HCM`);
    }
    return employee;
  }
}
