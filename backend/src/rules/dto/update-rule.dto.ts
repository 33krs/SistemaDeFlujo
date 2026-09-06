import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { RuleConditionDto } from './rule-condition.dto.js';
import { RuleActionsDto } from './rule-actions.dto.js';

export class UpdateRuleDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(['expense', 'vacation'])
  type?: string;

  @IsOptional()
  @IsInt()
  priority?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => RuleConditionDto)
  condition?: RuleConditionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RuleActionsDto)
  actions?: RuleActionsDto;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
