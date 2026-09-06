import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { KNOWN_ROLES } from '../../common/known-roles.js';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  rut?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  department?: string;

  @IsOptional()
  @IsIn(KNOWN_ROLES)
  role?: string;
}
