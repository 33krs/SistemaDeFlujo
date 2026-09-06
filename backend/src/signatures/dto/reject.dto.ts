import { IsString, IsUUID, Length, MaxLength, MinLength } from 'class-validator';

export class RejectDto {
  @IsUUID()
  stepId!: string;

  @IsString()
  @Length(6, 6)
  pin!: string;

  @IsString()
  @MinLength(5, { message: 'Debes indicar un motivo de al menos 5 caracteres' })
  @MaxLength(500)
  reason!: string;
}
