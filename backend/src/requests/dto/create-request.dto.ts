import { Type } from 'class-transformer';
import { IsIn, IsObject, IsOptional, IsString, ValidateNested, MaxLength, Min } from 'class-validator';
import { IsNumber } from 'class-validator';

export class RequestDataDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  days?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  providerRut?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  providerName?: string;
}

export class CreateRequestDto {
  @IsIn(['expense', 'vacation'])
  type!: string;

  @IsObject()
  @ValidateNested()
  @Type(() => RequestDataDto)
  data!: RequestDataDto;
}
