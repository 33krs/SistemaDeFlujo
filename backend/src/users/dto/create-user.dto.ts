import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { KNOWN_ROLES } from '../../common/known-roles.js';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  rut?: string;

  @IsString()
  @MaxLength(80)
  department!: string;

  @IsIn(KNOWN_ROLES)
  role!: string;

  @IsString()
  @Length(6, 6)
  pin!: string;
}
