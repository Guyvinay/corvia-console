export type SpaceStatus = 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
export type FieldType = 'TEXT' | 'EMAIL' | 'NUMBER' | 'DATE' | 'SELECT' | 'CHECKBOX' | 'TEXTAREA' | 'FILE';
export type FormStatus = 'DRAFT' | 'PUBLISHED';

export interface Space {
  id: number;
  tenantId: number;
  name: string;
  description: string;
  icon: string;
  accentColor: string;
  status: SpaceStatus;
  formCount: number;
  recordCount: number;
  fieldCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSpaceRequest {
  name: string;
  description: string;
  icon: string;
  accentColor: string;
}

export interface FieldDefinition {
  id: number;
  spaceId: number;
  name: string;
  label: string;
  description: string;
  type: FieldType;
  nullable: boolean;
  unique: boolean;
  indexed: boolean;
  uiConfig: FieldUiConfig;
  validationConfig: FieldValidationConfig;
  dbConfig: FieldDbConfig;
  usedInForms: number;
  createdAt: string;
  updatedAt: string;
}

export interface FieldDbConfig {
  nullable: boolean;
  unique: boolean;
  indexed: boolean;
}

export interface FieldUiConfig {
  placeholder?: string;
  helpText?: string;
  width?: 'full' | 'half';
  options?: SelectOption[];
}

export interface FieldValidationConfig {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface SelectOption { value: string; label: string; }

export interface SpaceForm {
  id: number;
  spaceId: number;
  name: string;
  description: string;
  status: FormStatus;
  version: number;
  tableName: string;
  fieldCount: number;
  recordCount: number;
  fields: FormFieldDefinition[];
  createdAt: string;
  updatedAt: string;
}

export interface FormFieldDefinition {
  id: number;
  formId: number;
  fieldDefinitionId: number;
  fieldDefinition: FieldDefinition;
  sortOrder: number;
  labelOverride?: string;
  placeholderOverride?: string;
  requiredOverride?: boolean;
  readOnly?: boolean;
  uiConfigOverride?: Partial<FieldUiConfig>;
  validationOverride?: Partial<FieldValidationConfig>;
}

export interface PagedResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  error: ApiError;
  timestamp: string;
}

export interface ApiError {
  code: number;
  message: string;
}
