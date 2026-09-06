import { IsString, Length } from 'class-validator';

export class ResetPinDto {
  @IsString()
  @Length(6, 6)
  pin!: string;
}
