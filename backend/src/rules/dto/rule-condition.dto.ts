import { IsIn, IsNumber } from 'class-validator';

export class RuleConditionDto {
  @IsIn(['amount', 'days'])
  field!: string;

  @IsIn(['>', '<', '=='])
  operator!: string;

  @IsNumber()
  value!: number;
}
