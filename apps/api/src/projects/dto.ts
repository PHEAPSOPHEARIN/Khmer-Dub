import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from 'class-validator';

export class LinksDto {
  @IsArray() @ArrayMaxSize(500)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true })
  urls!: string[];

  @IsOptional() @IsString() @MaxLength(4000)
  context?: string;
}

export class MoveDto {
  @IsString() id!: string;
  @IsIn(['up', 'down']) direction!: 'up' | 'down';
}

export class IdsDto {
  @IsOptional() @IsArray() @IsString({ each: true }) ids?: string[];
}

export class SettingsDto {
  @IsOptional() @IsBoolean() skipExisting?: boolean;
  @IsOptional() @IsBoolean() useExistingSrt?: boolean;
  @IsOptional() @IsBoolean() burnSubtitles?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(1) originalVolume?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1.5) khmerVolume?: number;
}

export class UpdateProjectDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(4000) context?: string;
}

export class CharacterDto {
  @IsString() @MaxLength(100) name!: string;
  @IsOptional() @IsString() gender?: string;
  @IsOptional() @IsString() @MaxLength(100) age?: string;
  @IsOptional() @IsString() @MaxLength(500) role?: string;
  @IsOptional() @IsString() @MaxLength(500) tone?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsString() voice?: string;
}

export class UpdateCharacterDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() gender?: string;
  @IsOptional() @IsString() @MaxLength(100) age?: string;
  @IsOptional() @IsString() @MaxLength(500) role?: string;
  @IsOptional() @IsString() @MaxLength(500) tone?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsString() voice?: string;
}

export class UpdateLineDto {
  @IsOptional() @IsString() zh?: string;
  @IsOptional() @IsString() km?: string;
  @IsOptional() @IsString() characterId?: string | null; // null = no speaker
  @IsOptional() @IsNumber() @Min(0) start?: number;
  @IsOptional() @IsNumber() @Min(0) end?: number;
  @IsOptional() @IsNumber() @Min(0.5) @Max(2) speed?: number | null; // null = automatic
}

export class NewLineDto {
  @IsNumber() @Min(0) start!: number;
  @IsOptional() @IsNumber() @Min(0) end?: number;
  @IsOptional() @IsString() zh?: string;
  @IsOptional() @IsString() km?: string;
}

export class BulkLinesDto {
  @IsArray() @ArrayMaxSize(5000) @IsString({ each: true }) ids!: string[];
  @IsOptional() @IsIn(['delete', 'patch']) action?: 'delete' | 'patch';
  @IsOptional() @IsString() characterId?: string | null;
  @IsOptional() @IsNumber() @Min(0.5) @Max(2) speed?: number | null;
}

export class DubDto {
  @IsOptional() @IsIn(['missing', 'all', 'lines']) mode?: 'missing' | 'all' | 'lines';
  @IsOptional() @IsArray() @IsString({ each: true }) ids?: string[];
}

export class TranslateDto {
  @IsOptional() @IsBoolean() onlyEmpty?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) ids?: string[];
}

export class RenderDto {
  @IsOptional() @IsBoolean() burnSubtitles?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(1) originalVolume?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1.5) khmerVolume?: number;
}
