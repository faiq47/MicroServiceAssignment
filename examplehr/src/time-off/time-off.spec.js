import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TimeOffService } from './time-off.service';
import { User } from '../entities/user.entity';
import { TimeOffRequest } from '../entities/time-off-request.entity';
import { HcmService } from '../hcm/hcm.service';
import { RequestStatus } from '../entities/enums';

describe('TimeOffService', () => {
  let service;
  let mockUserRepo;
  let mockTimeOffRepo;
  let mockHcmService;

  const ALICE = { id: 1, name: 'Alice Johnson', email: 'alice@example.com', leaveBalance: 15, hcmEmployeeId: 'EMP001', hcmLocationId: 'LOC01' };
  const BOB   = { id: 2, name: 'Bob Smith',     email: 'bob@example.com',   leaveBalance: 2,  hcmEmployeeId: 'EMP002', hcmLocationId: 'LOC01' };

  const pendingRequest = {
    id: 1,
    employeeId: 1,
    startDate: '2026-05-01',
    endDate: '2026-05-05',
    status: RequestStatus.PENDING,
    reason: null,
    reviewedById: null,
    reviewedAt: null,
  };

  beforeEach(async () => {
    mockUserRepo = {
      findOneBy: jest.fn(),
      decrement: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    mockTimeOffRepo = {
      create: jest.fn().mockImplementation((data) => ({ ...data })),
      save: jest.fn().mockImplementation((entity) =>
        Promise.resolve({ id: 1, createdAt: new Date(), ...entity }),
      ),
      findOne: jest.fn(),
    };

    mockHcmService = {
      getLeaveBalance: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        TimeOffService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(TimeOffRequest), useValue: mockTimeOffRepo },
        { provide: HcmService, useValue: mockHcmService },
      ],
    }).compile();

    service = moduleRef.get(TimeOffService);
  });

  // ── createRequest ────────────────────────────────────────────────────────
  describe('createRequest', () => {
    it('should create a PENDING request when balance is sufficient', async () => {
      mockUserRepo.findOneBy.mockResolvedValue({ ...ALICE });

      const result = await service.createRequest(1, '2026-05-01', '2026-05-05', 'Vacation');

      expect(mockTimeOffRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ employeeId: 1, status: RequestStatus.PENDING }),
      );
      expect(mockTimeOffRepo.save).toHaveBeenCalled();
      expect(result.status).toBe(RequestStatus.PENDING);
      expect(result.days).toBe(5);
    });

    it('should throw NotFoundException when employee does not exist', async () => {
      mockUserRepo.findOneBy.mockResolvedValue(null);

      await expect(service.createRequest(999, '2026-05-01', '2026-05-05')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when leave balance is insufficient', async () => {
      mockUserRepo.findOneBy.mockResolvedValue({ ...BOB });

      await expect(service.createRequest(2, '2026-05-01', '2026-05-05')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException for invalid date format', async () => {
      mockUserRepo.findOneBy.mockResolvedValue({ ...ALICE });

      await expect(service.createRequest(1, 'not-a-date', '2026-05-05')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when endDate is before startDate', async () => {
      mockUserRepo.findOneBy.mockResolvedValue({ ...ALICE });

      await expect(service.createRequest(1, '2026-05-10', '2026-05-01')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should create a 1-day request when startDate equals endDate', async () => {
      mockUserRepo.findOneBy.mockResolvedValue({ ...ALICE });

      const result = await service.createRequest(1, '2026-05-01', '2026-05-01');

      expect(result.days).toBe(1);
    });
  });

  // ── reviewRequest ────────────────────────────────────────────────────────
  describe('reviewRequest', () => {
    it('should approve a request when HCM balance is sufficient', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue({ ...pendingRequest });
      mockHcmService.getLeaveBalance.mockResolvedValue({ leaveBalance: 15 });

      const result = await service.reviewRequest(1, 'approved', 3);

      expect(mockHcmService.getLeaveBalance).toHaveBeenCalledWith(1);
      expect(mockUserRepo.decrement).toHaveBeenCalledWith({ id: 1 }, 'leaveBalance', 5);
      expect(result.status).toBe(RequestStatus.APPROVED);
      expect(result.reviewedById).toBe(3);
    });

    it('should reject a request without checking HCM balance', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue({ ...pendingRequest });

      const result = await service.reviewRequest(1, 'rejected', 3);

      expect(mockHcmService.getLeaveBalance).not.toHaveBeenCalled();
      expect(mockUserRepo.decrement).not.toHaveBeenCalled();
      expect(result.status).toBe(RequestStatus.REJECTED);
    });

    it('should throw BadRequestException when HCM balance is insufficient', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue({ ...pendingRequest });
      mockHcmService.getLeaveBalance.mockResolvedValue({ leaveBalance: 3 });

      await expect(service.reviewRequest(1, 'approved', 3)).rejects.toThrow(BadRequestException);
      expect(mockUserRepo.decrement).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when request does not exist', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue(null);

      await expect(service.reviewRequest(999, 'approved', 3)).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when request is already approved', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue({
        ...pendingRequest,
        status: RequestStatus.APPROVED,
      });

      await expect(service.reviewRequest(1, 'rejected', 3)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when request is already rejected', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue({
        ...pendingRequest,
        status: RequestStatus.REJECTED,
      });

      await expect(service.reviewRequest(1, 'approved', 3)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for an invalid action value', async () => {
      await expect(service.reviewRequest(1, 'cancel', 3)).rejects.toThrow(BadRequestException);
      expect(mockTimeOffRepo.findOne).not.toHaveBeenCalled();
    });

    it('should set reviewedAt timestamp on review', async () => {
      mockTimeOffRepo.findOne.mockResolvedValue({ ...pendingRequest });
      mockHcmService.getLeaveBalance.mockResolvedValue({ leaveBalance: 15 });

      const result = await service.reviewRequest(1, 'approved', 3);

      expect(result.reviewedAt).toBeInstanceOf(Date);
    });
  });
});
