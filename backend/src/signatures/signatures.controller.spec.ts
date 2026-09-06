import { Test, TestingModule } from '@nestjs/testing';
import { SignaturesController } from './signatures.controller.js';
import { SignaturesService } from './signatures.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

describe('SignaturesController', () => {
  let controller: SignaturesController;
  let signaturesService: { signApproval: ReturnType<typeof vi.fn>; rejectApproval: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    signaturesService = {
      signApproval: vi.fn().mockResolvedValue({ success: true }),
      rejectApproval: vi.fn().mockResolvedValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SignaturesController],
      providers: [{ provide: SignaturesService, useValue: signaturesService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<SignaturesController>(SignaturesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('signs using the authenticated user instead of a client-supplied userId', async () => {
    const user = { id: 'user-1', role: 'jefatura', department: 'Operaciones' };
    const req = { ip: '10.0.0.5' };

    await controller.signApproval({ stepId: 'step-1', pin: '123456' } as any, user, req);

    expect(signaturesService.signApproval).toHaveBeenCalledWith(user, 'step-1', '123456', '10.0.0.5');
  });

  it('rejects using the authenticated user and the provided reason', async () => {
    const user = { id: 'user-1', role: 'jefatura', department: 'Operaciones' };
    const req = { ip: '10.0.0.5' };

    await controller.rejectApproval({ stepId: 'step-1', pin: '123456', reason: 'Monto excesivo' } as any, user, req);

    expect(signaturesService.rejectApproval).toHaveBeenCalledWith(user, 'step-1', '123456', 'Monto excesivo', '10.0.0.5');
  });
});
