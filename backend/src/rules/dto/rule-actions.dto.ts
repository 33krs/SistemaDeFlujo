import { IsIn, IsOptional } from 'class-validator';
import { KNOWN_ROLES } from '../../common/known-roles.js';

export class RuleActionsDto {
  @IsOptional()
  @IsIn(KNOWN_ROLES)
  addStep?: string;

  @IsOptional()
  @IsIn(KNOWN_ROLES)
  skipStep?: string;
}
