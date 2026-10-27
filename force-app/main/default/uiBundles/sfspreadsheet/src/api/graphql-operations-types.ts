export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  Base64: { input: string; output: string; }
  Currency: { input: number | string; output: number; }
  Date: { input: string; output: string; }
  DateTime: { input: string; output: string; }
  Double: { input: number | string; output: number; }
  Email: { input: string; output: string; }
  EncryptedString: { input: string; output: string; }
  /** Can be set to an ID or a Reference to the result of another mutation operation. */
  IdOrRef: { input: string; output: string; }
  JSON: { input: string; output: string; }
  Latitude: { input: number | string; output: number; }
  /** A 64-bit signed integer */
  Long: { input: number; output: number; }
  LongTextArea: { input: string; output: string; }
  Longitude: { input: number | string; output: number; }
  MultiPicklist: { input: string; output: string; }
  Percent: { input: number | string; output: number; }
  PhoneNumber: { input: string; output: string; }
  Picklist: { input: string; output: string; }
  RichTextArea: { input: string; output: string; }
  TextArea: { input: string; output: string; }
  Time: { input: string; output: string; }
  Url: { input: string; output: string; }
};

export enum DataType {
  Address = 'ADDRESS',
  Anytype = 'ANYTYPE',
  Base64 = 'BASE64',
  Boolean = 'BOOLEAN',
  Combobox = 'COMBOBOX',
  Complexvalue = 'COMPLEXVALUE',
  Currency = 'CURRENCY',
  Date = 'DATE',
  Datetime = 'DATETIME',
  Double = 'DOUBLE',
  Email = 'EMAIL',
  Encryptedstring = 'ENCRYPTEDSTRING',
  Int = 'INT',
  Json = 'JSON',
  Junctionidlist = 'JUNCTIONIDLIST',
  Location = 'LOCATION',
  Long = 'LONG',
  Multipicklist = 'MULTIPICKLIST',
  Percent = 'PERCENT',
  Phone = 'PHONE',
  Picklist = 'PICKLIST',
  Reference = 'REFERENCE',
  String = 'STRING',
  Textarea = 'TEXTAREA',
  Time = 'TIME',
  Url = 'URL'
}

export enum FieldExtraTypeInfo {
  ExternalLookup = 'EXTERNAL_LOOKUP',
  ImageUrl = 'IMAGE_URL',
  IndirectLookup = 'INDIRECT_LOOKUP',
  Personname = 'PERSONNAME',
  Plaintextarea = 'PLAINTEXTAREA',
  Richtextarea = 'RICHTEXTAREA',
  SwitchablePersonname = 'SWITCHABLE_PERSONNAME'
}

export type Financial_Assumption__CCreateRepresentation = {
  COGS_Percent_Of_Revenue__c?: InputMaybe<Scalars['Percent']['input']>;
  CurrencyIsoCode?: InputMaybe<Scalars['Picklist']['input']>;
  Financial_Spread__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  OpEx_Growth_Percent__c?: InputMaybe<Scalars['Percent']['input']>;
  Revenue_Growth_Percent__c?: InputMaybe<Scalars['Percent']['input']>;
};

export type Financial_Assumption__CUpdateRepresentation = {
  COGS_Percent_Of_Revenue__c?: InputMaybe<Scalars['Percent']['input']>;
  CurrencyIsoCode?: InputMaybe<Scalars['Picklist']['input']>;
  OpEx_Growth_Percent__c?: InputMaybe<Scalars['Percent']['input']>;
  Revenue_Growth_Percent__c?: InputMaybe<Scalars['Percent']['input']>;
};

export type Financial_Detail_Item__CCreateRepresentation = {
  Amount__c?: InputMaybe<Scalars['Currency']['input']>;
  CurrencyIsoCode?: InputMaybe<Scalars['Picklist']['input']>;
  Detail_1__c?: InputMaybe<Scalars['String']['input']>;
  Detail_2__c?: InputMaybe<Scalars['String']['input']>;
  Detail_3__c?: InputMaybe<Scalars['String']['input']>;
  Detail_Type__c?: InputMaybe<Scalars['Picklist']['input']>;
  Financial_Period__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  Item_Name__c?: InputMaybe<Scalars['String']['input']>;
  Target_Line_Item_Code__c?: InputMaybe<Scalars['String']['input']>;
};

export type Financial_Period__CCreateRepresentation = {
  CurrencyIsoCode?: InputMaybe<Scalars['Picklist']['input']>;
  Financial_Spread__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  Period_End_Date__c?: InputMaybe<Scalars['Date']['input']>;
  Period_Label__c?: InputMaybe<Scalars['String']['input']>;
  Period_Type__c?: InputMaybe<Scalars['Picklist']['input']>;
  Scenario__c?: InputMaybe<Scalars['Picklist']['input']>;
  Sequence__c?: InputMaybe<Scalars['Double']['input']>;
};

export type Financial_Spread__CCreateRepresentation = {
  Account__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  Contact__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  CurrencyIsoCode?: InputMaybe<Scalars['Picklist']['input']>;
  Is_Consolidated__c?: InputMaybe<Scalars['Boolean']['input']>;
  Location__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  OwnerId?: InputMaybe<Scalars['IdOrRef']['input']>;
  Parent_Spread__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  Primary_Asset__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  Related_Opportunity__c?: InputMaybe<Scalars['IdOrRef']['input']>;
  Spread_Label__c?: InputMaybe<Scalars['String']['input']>;
  Statement_Category__c?: InputMaybe<Scalars['String']['input']>;
  Status__c?: InputMaybe<Scalars['Picklist']['input']>;
};

export enum FormFactor {
  Large = 'LARGE',
  Medium = 'MEDIUM',
  Small = 'SMALL'
}

export enum LayoutComponentType {
  Canvas = 'CANVAS',
  CustomLink = 'CUSTOM_LINK',
  EmptySpace = 'EMPTY_SPACE',
  Field = 'FIELD',
  ReportChart = 'REPORT_CHART',
  VisualforcePage = 'VISUALFORCE_PAGE'
}

export enum LayoutMode {
  Create = 'CREATE',
  Edit = 'EDIT',
  View = 'VIEW'
}

export enum LayoutType {
  Compact = 'COMPACT',
  Full = 'FULL'
}

export enum ResultOrder {
  Asc = 'ASC',
  Desc = 'DESC'
}

export enum TabOrder {
  LeftRight = 'LEFT_RIGHT',
  TopDown = 'TOP_DOWN'
}

export enum UiBehavior {
  Edit = 'EDIT',
  Readonly = 'READONLY',
  Required = 'REQUIRED'
}

export type CreateAssumptionsMutationVariables = Exact<{
  input: Financial_Assumption__CCreateRepresentation;
}>;


export type CreateAssumptionsMutation = { uiapi: { Financial_Assumption__cCreate?: { Record?: { Id: string, Financial_Spread__c?: { value?: string | null } | null, Revenue_Growth_Percent__c?: { value?: number | null } | null, COGS_Percent_Of_Revenue__c?: { value?: number | null } | null, OpEx_Growth_Percent__c?: { value?: number | null } | null } | null } | null } };

export type CreateDetailItemMutationVariables = Exact<{
  input: Financial_Detail_Item__CCreateRepresentation;
}>;


export type CreateDetailItemMutation = { uiapi: { Financial_Detail_Item__cCreate?: { Record?: { Id: string, Financial_Period__c?: { value?: string | null } | null, Detail_Type__c?: { value?: string | null } | null, Target_Line_Item_Code__c?: { value?: string | null } | null, Item_Name__c?: { value?: string | null } | null, Amount__c?: { value?: number | null } | null, Detail_1__c?: { value?: string | null } | null, Detail_2__c?: { value?: string | null } | null, Detail_3__c?: { value?: string | null } | null } | null } | null } };

export type CreatePeriodMutationVariables = Exact<{
  input: Financial_Period__CCreateRepresentation;
}>;


export type CreatePeriodMutation = { uiapi: { Financial_Period__cCreate?: { Record?: { Id: string, Financial_Spread__c?: { value?: string | null } | null, Period_Label__c?: { value?: string | null } | null, Period_End_Date__c?: { value?: string | null } | null, Period_Type__c?: { value?: string | null } | null, Sequence__c?: { value?: number | null } | null, Scenario__c?: { value?: string | null } | null } | null } | null } };

export type CreateSpreadMutationVariables = Exact<{
  input: Financial_Spread__CCreateRepresentation;
}>;


export type CreateSpreadMutation = { uiapi: { Financial_Spread__cCreate?: { Record?: { Id: string, Account__c?: { value?: string | null } | null, Contact__c?: { value?: string | null } | null, Location__c?: { value?: string | null } | null, Related_Opportunity__c?: { value?: string | null } | null, Statement_Category__c?: { value?: string | null } | null, Status__c?: { value?: string | null } | null, Spread_Label__c?: { value?: string | null } | null, Parent_Spread__c?: { value?: string | null } | null, Is_Consolidated__c?: { value?: boolean | null } | null } | null } | null } };

export type DeleteDetailItemMutationVariables = Exact<{
  id: Scalars['IdOrRef']['input'];
}>;


export type DeleteDetailItemMutation = { uiapi: { Financial_Detail_Item__cDelete?: { Id?: string | null } | null } };

export type DeletePeriodMutationVariables = Exact<{
  id: Scalars['IdOrRef']['input'];
}>;


export type DeletePeriodMutation = { uiapi: { Financial_Period__cDelete?: { Id?: string | null } | null } };

export type GetAccountByIdQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetAccountByIdQuery = { uiapi: { query: { Account?: { edges?: Array<{ node?: { Id: string, Name?: { value?: string | null } | null, Industry?: { value?: string | null } | null, Phone?: { value?: string | null } | null, Website?: { value?: string | null } | null, Owner?: { Name?: { value?: string | null } | null } | null } | null } | null> | null } | null } } };

export type GetAssetByIdQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetAssetByIdQuery = { uiapi: { query: { Asset?: { edges?: Array<{ node?: { Id: string, Name?: { value?: string | null } | null, Description?: { value?: string | null } | null, Status?: { value?: string | null } | null, SerialNumber?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type GetAssumptionsForSpreadQueryVariables = Exact<{
  spreadId: Scalars['ID']['input'];
}>;


export type GetAssumptionsForSpreadQuery = { uiapi: { query: { Financial_Assumption__c?: { edges?: Array<{ node?: { Id: string, Financial_Spread__c?: { value?: string | null } | null, Revenue_Growth_Percent__c?: { value?: number | null } | null, COGS_Percent_Of_Revenue__c?: { value?: number | null } | null, OpEx_Growth_Percent__c?: { value?: number | null } | null } | null } | null> | null } | null } } };

export type GetContactByIdQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetContactByIdQuery = { uiapi: { query: { Contact?: { edges?: Array<{ node?: { Id: string, FirstName?: { value?: string | null } | null, LastName?: { value?: string | null } | null, Email?: { value?: string | null } | null, Phone?: { value?: string | null } | null, Account?: { Name?: { value?: string | null } | null } | null } | null } | null> | null } | null } } };

export type GetDetailItemsForPeriodsQueryVariables = Exact<{
  periodIds?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type GetDetailItemsForPeriodsQuery = { uiapi: { query: { Financial_Detail_Item__c?: { edges?: Array<{ node?: { Id: string, Financial_Period__c?: { value?: string | null } | null, Detail_Type__c?: { value?: string | null } | null, Target_Line_Item_Code__c?: { value?: string | null } | null, Item_Name__c?: { value?: string | null } | null, Amount__c?: { value?: number | null } | null, Detail_1__c?: { value?: string | null } | null, Detail_2__c?: { value?: string | null } | null, Detail_3__c?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type GetLineValuesForPeriodsQueryVariables = Exact<{
  periodIds?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type GetLineValuesForPeriodsQuery = { uiapi: { query: { Financial_Line_Value__c?: { edges?: Array<{ node?: { Id: string, Financial_Period__c?: { value?: string | null } | null, Line_Item_Code__c?: { value?: string | null } | null, Value__c?: { value?: number | null } | null } | null } | null> | null } | null } } };

export type GetLocationByIdQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetLocationByIdQuery = { uiapi: { query: { Location?: { edges?: Array<{ node?: { Id: string, Name?: { value?: string | null } | null, Addresses?: { edges?: Array<{ node?: { Id: string, Address?: { Street?: { value?: string | null } | null, City?: { value?: string | null } | null, State?: { value?: string | null } | null, PostalCode?: { value?: string | null } | null } | null } | null } | null> | null } | null } | null } | null> | null } | null } } };

export type GetPeriodsForSpreadQueryVariables = Exact<{
  spreadId: Scalars['ID']['input'];
}>;


export type GetPeriodsForSpreadQuery = { uiapi: { query: { Financial_Period__c?: { edges?: Array<{ node?: { Id: string, Financial_Spread__c?: { value?: string | null } | null, Period_Label__c?: { value?: string | null } | null, Period_End_Date__c?: { value?: string | null } | null, Period_Type__c?: { value?: string | null } | null, Sequence__c?: { value?: number | null } | null, Scenario__c?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type GetSpreadByIdQueryVariables = Exact<{
  spreadId: Scalars['ID']['input'];
}>;


export type GetSpreadByIdQuery = { uiapi: { query: { Financial_Spread__c?: { edges?: Array<{ node?: { Id: string, Account__c?: { value?: string | null } | null, Contact__c?: { value?: string | null } | null, Location__c?: { value?: string | null } | null, Related_Opportunity__c?: { value?: string | null } | null, Statement_Category__c?: { value?: string | null } | null, Status__c?: { value?: string | null } | null, Spread_Label__c?: { value?: string | null } | null, Parent_Spread__c?: { value?: string | null } | null, Is_Consolidated__c?: { value?: boolean | null } | null, Primary_Asset__c?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type ListConsolidationCandidatesQueryVariables = Exact<{
  excludeSpreadId: Scalars['ID']['input'];
  labelTerm: Scalars['String']['input'];
}>;


export type ListConsolidationCandidatesQuery = { uiapi: { query: { Financial_Spread__c?: { edges?: Array<{ node?: { Id: string, Account__c?: { value?: string | null } | null, Contact__c?: { value?: string | null } | null, Location__c?: { value?: string | null } | null, Related_Opportunity__c?: { value?: string | null } | null, Statement_Category__c?: { value?: string | null } | null, Status__c?: { value?: string | null } | null, Spread_Label__c?: { value?: string | null } | null, Parent_Spread__c?: { value?: string | null } | null, Is_Consolidated__c?: { value?: boolean | null } | null } | null } | null> | null } | null } } };

export type ListRecentSpreadsQueryVariables = Exact<{
  limit: Scalars['Int']['input'];
}>;


export type ListRecentSpreadsQuery = { uiapi: { query: { Financial_Spread__c?: { edges?: Array<{ node?: { Id: string, Account__c?: { value?: string | null } | null, Contact__c?: { value?: string | null } | null, Location__c?: { value?: string | null } | null, Related_Opportunity__c?: { value?: string | null } | null, Statement_Category__c?: { value?: string | null } | null, Status__c?: { value?: string | null } | null, Spread_Label__c?: { value?: string | null } | null, Parent_Spread__c?: { value?: string | null } | null, Is_Consolidated__c?: { value?: boolean | null } | null } | null } | null> | null } | null } } };

export type SearchSpreadsByAccountQueryVariables = Exact<{
  accountId: Scalars['ID']['input'];
}>;


export type SearchSpreadsByAccountQuery = { uiapi: { query: { Financial_Spread__c?: { edges?: Array<{ node?: { Id: string, Account__c?: { value?: string | null } | null, Contact__c?: { value?: string | null } | null, Location__c?: { value?: string | null } | null, Related_Opportunity__c?: { value?: string | null } | null, Statement_Category__c?: { value?: string | null } | null, Status__c?: { value?: string | null } | null, Spread_Label__c?: { value?: string | null } | null, Parent_Spread__c?: { value?: string | null } | null, Is_Consolidated__c?: { value?: boolean | null } | null } | null } | null> | null } | null } } };

export type SearchSpreadsByContactQueryVariables = Exact<{
  contactId: Scalars['ID']['input'];
}>;


export type SearchSpreadsByContactQuery = { uiapi: { query: { Financial_Spread__c?: { edges?: Array<{ node?: { Id: string, Account__c?: { value?: string | null } | null, Contact__c?: { value?: string | null } | null, Location__c?: { value?: string | null } | null, Related_Opportunity__c?: { value?: string | null } | null, Statement_Category__c?: { value?: string | null } | null, Status__c?: { value?: string | null } | null, Spread_Label__c?: { value?: string | null } | null, Parent_Spread__c?: { value?: string | null } | null, Is_Consolidated__c?: { value?: boolean | null } | null } | null } | null> | null } | null } } };

export type SearchSubjectContactsQueryVariables = Exact<{
  term: Scalars['String']['input'];
}>;


export type SearchSubjectContactsQuery = { uiapi: { query: { Contact?: { edges?: Array<{ node?: { Id: string, FirstName?: { value?: string | null } | null, LastName?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type SearchSubjectLocationsQueryVariables = Exact<{
  term: Scalars['String']['input'];
}>;


export type SearchSubjectLocationsQuery = { uiapi: { query: { Location?: { edges?: Array<{ node?: { Id: string, Name?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type SearchSubjectAccountsQueryVariables = Exact<{
  term: Scalars['String']['input'];
}>;


export type SearchSubjectAccountsQuery = { uiapi: { query: { Account?: { edges?: Array<{ node?: { Id: string, Name?: { value?: string | null } | null } | null } | null> | null } | null } } };

export type UpdateAssumptionsMutationVariables = Exact<{
  id: Scalars['IdOrRef']['input'];
  input: Financial_Assumption__CUpdateRepresentation;
}>;


export type UpdateAssumptionsMutation = { uiapi: { Financial_Assumption__cUpdate?: { Record?: { Id: string, Financial_Spread__c?: { value?: string | null } | null, Revenue_Growth_Percent__c?: { value?: number | null } | null, COGS_Percent_Of_Revenue__c?: { value?: number | null } | null, OpEx_Growth_Percent__c?: { value?: number | null } | null } | null } | null } };
