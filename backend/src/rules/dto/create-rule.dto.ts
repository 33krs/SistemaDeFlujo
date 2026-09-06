import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { RuleConditionDto } from './rule-condition.dto.js';
import { RuleActionsDto } from './rule-actions.dto.js';

export class CreateRuleDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsIn(['expense', 'vacation'])
  type!: string;

  @IsInt()
  priority!: number;

  @ValidateNested()
  @Type(() => RuleConditionDto)
  condition!: RuleConditionDto;

  @ValidateNested()
  @Type(() => RuleActionsDto)
  actions!: RuleActionsDto;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
