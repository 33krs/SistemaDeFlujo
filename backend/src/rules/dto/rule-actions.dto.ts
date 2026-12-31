import { IsIn, IsOptional } from 'class-validator';
import { APPROVER_ROLES } from '../../common/known-roles.js';

export class RuleActionsDto {
  @IsOptional()
  @IsIn(APPROVER_ROLES)
  addStep?: string;

  @IsOptional()
  @IsIn(APPROVER_ROLES)
  skipStep?: string;
}
