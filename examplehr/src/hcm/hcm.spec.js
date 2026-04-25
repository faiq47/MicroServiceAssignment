import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { NotFoundException } from '@nestjs/common';
import { HcmService } from './hcm.service';
import { User } from '../entities/user.entity';
import { UserRole } from '../entities/enums';

const MOCK_HCM_EMPLOYEES = [
  { employeeId: 'EMP001', name: 'Alice Johnson', email: 'alice@example.com', locationId: 'LOC01', leaveBalance: 15, role: 'employee' },
  { employeeId: 'EMP002', name: 'Bob Smith', email: 'bob@example.com', locationId: 'LOC01', leaveBalance: 2, role: 'employee' },
  { employeeId: 'EMP003', name: 'Carol Williams', email: 'carol@example.com', locationId: 'LOC02', leaveBalance: 20, role: 'manager' },
];

describe('HcmService', () => {
  let service;
  let mockUserRepo;
  let mockHttpService;

  beforeEach(async () => {
    mockUserRepo = {
      findOneBy: jest.fn(),
      upsert: jest.fn().mockResolvedValue({}),
      save: jest.fn().mockImplementation((u) => Promise.resolve(u)),
    };

    mockHttpService = {
      get: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        HcmService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: HttpService, useValue: mockHttpService },
      ],
    }).compile();

    service = moduleRef.get(HcmService);

    delete process.env.HCM_API_URL;
    delete process.env.HCM_REALTIME_API_URL;
  });

  afterEach(() => {
    delete process.env.HCM_API_URL;
    delete process.env.HCM_REALTIME_API_URL;
  });

  // ── mapRole ─────────────────────────────────────────────────────────────
  describe('mapRole', () => {
    it('should return MANAGER for "manager"', () => {
      expect(service.mapRole('manager')).toBe(UserRole.MANAGER);
    });

    it('should return MANAGER for "MANAGER" (case-insensitive)', () => {
      expect(service.mapRole('MANAGER')).toBe(UserRole.MANAGER);
    });

    it('should default to EMPLOYEE for any other value', () => {
      expect(service.mapRole('employee')).toBe(UserRole.EMPLOYEE);
      expect(service.mapRole(null)).toBe(UserRole.EMPLOYEE);
      expect(service.mapRole('')).toBe(UserRole.EMPLOYEE);
    });
  });

  // ── syncAll ──────────────────────────────────────────────────────────────
  describe('syncAll', () => {
    it('should skip sync when HCM_API_URL is not set', async () => {
      await service.syncAll();
      expect(mockHttpService.get).not.toHaveBeenCalled();
    });

    it('should skip sync when already syncing', async () => {
      service.isSyncing = true;
      process.env.HCM_API_URL = 'http://mock-hcm/employees';
      await service.syncAll();
      expect(mockHttpService.get).not.toHaveBeenCalled();
      service.isSyncing = false;
    });

    it('should create new employees when they do not exist', async () => {
      process.env.HCM_API_URL = 'http://mock-hcm/employees';
      mockHttpService.get.mockReturnValue(of({ data: MOCK_HCM_EMPLOYEES }));
      mockUserRepo.findOneBy.mockResolvedValue(null);

      await service.syncAll();

      expect(mockUserRepo.upsert).toHaveBeenCalledTimes(MOCK_HCM_EMPLOYEES.length);
      expect(mockUserRepo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ hcmEmployeeId: 'EMP001', name: 'Alice Johnson' }),
        expect.any(Object),
      );
    });

    it('should update existing employees on re-sync', async () => {
      process.env.HCM_API_URL = 'http://mock-hcm/employees';
      mockHttpService.get.mockReturnValue(of({ data: MOCK_HCM_EMPLOYEES }));
      mockUserRepo.findOneBy.mockResolvedValue({ id: 1, hcmEmployeeId: 'EMP001' });

      await service.syncAll();

      expect(mockUserRepo.upsert).toHaveBeenCalledTimes(MOCK_HCM_EMPLOYEES.length);
    });

    it('should reset isSyncing to false after completion', async () => {
      process.env.HCM_API_URL = 'http://mock-hcm/employees';
      mockHttpService.get.mockReturnValue(of({ data: [] }));

      await service.syncAll();

      expect(service.isSyncing).toBe(false);
    });

    it('should reset isSyncing to false even if an error occurs', async () => {
      process.env.HCM_API_URL = 'http://mock-hcm/employees';
      mockHttpService.get.mockReturnValue(throwError(() => new Error('Network error')));

      await expect(service.syncAll()).rejects.toThrow('Network error');
      expect(service.isSyncing).toBe(false);
    });
  });

  // ── getLeaveBalance ──────────────────────────────────────────────────────
  describe('getLeaveBalance', () => {
    const mockUser = {
      id: 1,
      name: 'Alice Johnson',
      email: 'alice@example.com',
      leaveBalance: 15,
      hcmEmployeeId: 'EMP001',
      hcmLocationId: 'LOC01',
    };

    it('should throw NotFoundException when employee does not exist', async () => {
      mockUserRepo.findOneBy.mockResolvedValue(null);

      await expect(service.getLeaveBalance(999)).rejects.toThrow(NotFoundException);
    });

    it('should return cached balance when HCM_REALTIME_API_URL is not set', async () => {
      mockUserRepo.findOneBy.mockResolvedValue({ ...mockUser });

      const result = await service.getLeaveBalance(1);

      expect(mockHttpService.get).not.toHaveBeenCalled();
      expect(result.leaveBalance).toBe(15);
      expect(result.id).toBe(1);
      expect(result.name).toBe('Alice Johnson');
    });

    it('should fetch balance from HCM when HCM_REALTIME_API_URL is set', async () => {
      process.env.HCM_REALTIME_API_URL = 'http://mock-hcm/employees';
      mockUserRepo.findOneBy.mockResolvedValue({ ...mockUser });
      mockHttpService.get.mockReturnValue(of({ data: { leaveBalance: 15 } }));

      const result = await service.getLeaveBalance(1);

      expect(mockHttpService.get).toHaveBeenCalledWith('http://mock-hcm/employees/EMP001');
      expect(result.leaveBalance).toBe(15);
    });

    it('should update local DB when HCM returns a different balance', async () => {
      process.env.HCM_REALTIME_API_URL = 'http://mock-hcm/employees';
      mockUserRepo.findOneBy.mockResolvedValue({ ...mockUser, leaveBalance: 10 });
      mockHttpService.get.mockReturnValue(of({ data: { leaveBalance: 15 } }));

      const result = await service.getLeaveBalance(1);

      expect(mockUserRepo.save).toHaveBeenCalledWith(expect.objectContaining({ leaveBalance: 15 }));
      expect(result.leaveBalance).toBe(15);
    });

    it('should not update local DB when HCM balance matches local', async () => {
      process.env.HCM_REALTIME_API_URL = 'http://mock-hcm/employees';
      mockUserRepo.findOneBy.mockResolvedValue({ ...mockUser });
      mockHttpService.get.mockReturnValue(of({ data: { leaveBalance: 15 } }));

      await service.getLeaveBalance(1);

      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });

    it('should fall back to cached balance when HCM call fails', async () => {
      process.env.HCM_REALTIME_API_URL = 'http://mock-hcm/employees';
      mockUserRepo.findOneBy.mockResolvedValue({ ...mockUser });
      mockHttpService.get.mockReturnValue(throwError(() => new Error('Timeout')));

      const result = await service.getLeaveBalance(1);

      expect(result.leaveBalance).toBe(15);
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });
  });
});
