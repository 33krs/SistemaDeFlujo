import { IsString, IsUUID, Length } from 'class-validator';

export class SignDto {
  @IsUUID()
  stepId!: string;

  @IsString()
  @Length(6, 6)
  pin!: string;
}
