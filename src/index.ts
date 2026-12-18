// Import and auto-install polyfills first
// This ensures localStorage, cookies, and history work in custom protocols
import './polyfills';

export { HaexVaultSdk } from "./client";
export { DatabaseAPI } from "./api/database";
export { FilesystemAPI } from "./api/filesystem";
export { KnownPath } from "./api/filesystem";
export type {
  FileStat,
  DirEntry,
  SaveFilesItem,
  SaveFilesOptions,
  SaveFilesResult,
  SelectFolderOptions,
  SelectFileOptions,
  KnownPaths,
} from "./api/filesystem";
export { WebAPI } from "./api/web";
export { WebSocketAPI } from "./api/webSocket";
export type { HaexSocket, SocketErrorReason, WebSocketOptions } from "./api/webSocket";
export { PermissionsAPI } from "./api/permissions";
export { RemoteStorageAPI } from "./api/remoteStorage";
export { EncryptedFoldersAPI } from "./api/encryptedFolders";
export type {
  EncryptedFolderAccess,
  EncryptedFolderChoice,
  EncryptedFolderEntry,
  EncryptedFolderProviderErrorKind,
} from "./api/encryptedFolders";
export { ENCRYPTED_FOLDER_COMMANDS, type EncryptedFolderCommand } from "./commands/encryptedFolders";
export { LocalSendAPI, LOCALSEND_EVENTS } from "./api/localsend";
export { SpacesAPI, type SpaceAssignment } from "./api/spaces";
export { ShellAPI } from "./api/shell";
export type {
  ShellCreateOptions,
  ShellCreateResponse,
  ShellOutputEvent,
  ShellExitEvent,
} from "./api/shell";
export { PasswordsAPI } from "./api/passwords";
export type {
  PasswordItemSummary,
  PasswordItemFull,
  PasswordKeyValue,
  PasswordKeyValueInput,
  PasswordInput,
} from "./types/passwords";
export { ContactsAPI } from "./api/contacts";
export type {
  ContactDetail,
  ContactHaexVaultAddresses,
  ContactHaexVaultDevice,
  ContactList,
  ContactListOptions,
  ContactSummary,
  ContactValue,
} from "./types/contacts";
export { ModelsAPI } from "./api/models";
export type {
  ExtensionModel,
  ModelAccessRequest,
  ModelEffort,
  ModelJob,
  ModelJobAttempt,
  ModelJobCompletion,
  ModelJobErrorCode,
  ModelJobFormat,
  ModelJobImage,
  ModelJobProvenance,
  ModelJobStep,
  ModelPlace,
} from "./types/models";
export { PeersAPI, PeerError, PEER_ERROR_KINDS, type PeerErrorKind } from "./api/peers";
export type {
  PeerChannelClosed,
  PeerChannelOpened,
  PeerErrorReason,
  PeerEventMap,
  PeerEventType,
  PeerInviteStatus,
  PeerJoined,
  PeerMessage,
  PeerVisibility,
} from "./types/peers";
export { MailAPI, MAIL_AUTH_REFUSED, isMailAuthRefused } from "./api/mail";
export type {
  ConnectionSecurity,
  ImapConfig,
  SmtpConfig,
  MailAccount,
  MailAddress,
  MailboxInfo,
  MessageEnvelope,
  Attachment as MailAttachment,
  MailMessage,
  FetchRange as MailFetchRange,
  MailSearchCriteria,
  MailSearchResult,
  OutgoingAttachment,
  OutgoingMessage,
  MailNewMessagesEvent,
} from "./types/mail";
export { NotificationsAPI } from "./api/notifications";
export { BackendAPI, BackendCallError } from "./api/backend";
export type { BackendErrorClass } from "./api/backend";
export { TabAPI } from "./api/tab";
export { HeaderAPI } from "./api/header";
export type {
  HeaderBreadcrumb,
  HeaderButton,
  HeaderChoice,
  HeaderCollapse,
  HeaderCollapseForm,
  HeaderControl,
  HeaderControlBase,
  HeaderDescription,
  HeaderEvent,
  HeaderEventKind,
  HeaderMenu,
  HeaderMenuItem,
  HeaderOption,
  HeaderSearch,
  HeaderSegment,
  HeaderSeparator,
  HeaderTitle,
  HeaderToggle,
} from "./types/header";
export { DialogAPI, type ConfirmOptions } from "./api/dialog";
export { OpenersAPI, type MailFields, type OpenRequest } from "./api/openers";
export { ToolsAPI, type ToolContext, type ToolHandler } from "./api/tools";
export type {
  DeepLink,
  NotificationAction,
  NotificationOptions,
  NotificationClickEvent,
} from "./api/notifications";
export { PASSWORD_COMMANDS, type PasswordCommand } from "./commands/passwords";
export { CONTACT_COMMANDS, type ContactCommand } from "./commands/contacts";
export { MODEL_COMMANDS, type ModelCommand } from "./commands/models";
export { PEER_COMMANDS, type PeerCommand } from "./commands/peers";
export { MAIL_COMMANDS, type MailCommand } from "./commands/mail";
export { NOTIFICATION_COMMANDS, type NotificationCommand } from "./commands/notifications";
export type {
  DeviceType,
  DeviceInfo,
  Device,
  FileInfo as LocalSendFileInfo,
  ServerInfo,
  ServerStatus,
  LocalSendSettings,
  PendingTransfer,
  TransferProgress,
  TransferState,
  TransferDirection,
  LocalSendEvent,
} from "./api/localsend";
export type {
  StorageBackendInfo as RemoteStorageBackendInfo,
  StorageBackendType as RemoteStorageBackendType,
  S3BackendInfo as RemoteS3BackendInfo,
  FolderBackendInfo as RemoteFolderBackendInfo,
  WebDavProposal as RemoteWebDavProposal,
  SftpProposal as RemoteSftpProposal,
  S3Config as RemoteS3Config,
  S3PublicConfig as RemoteS3PublicConfig,
  S3Proposal as RemoteS3Proposal,
  AddBackendRequest as RemoteAddBackendRequest,
  UpdateBackendRequest as RemoteUpdateBackendRequest,
  StorageObjectInfo as RemoteStorageObjectInfo,
} from "./api/remoteStorage";
export type {
  StorageConfig,
  AuthUser,
  LoginResponse as SyncServerLoginResponse,
  LoginRequest as SyncServerLoginRequest,
  RefreshRequest as SyncServerRefreshRequest,
  ServerInfo as SyncServerInfo,
  ErrorResponse as SyncServerErrorResponse,
  CreateSpaceRequest,
  InviteMemberRequest,
  RegisterKeypairRequest,
} from "./api/syncServer";

export type {
  HaexHubRequest,
  HaexHubResponse,
  HaexHubConfig,
  HaexHubEvent,
  EventCallback,
  PermissionResponse,
  PermissionErrorBase,
  PermissionDeniedError,
  PermissionPromptError,
  DatabasePermission,
  DatabasePermissionRequest,
  DatabaseQueryParams,
  DatabaseQueryResult,
  DatabaseExecuteParams,
  DatabaseTableInfo,
  DatabaseColumnInfo,
  ExtensionInfo,
  ExtensionManifest,
  ManifestI18nEntry,
  ManifestTool,
  ManifestToolEffect,
  ApplicationContext,
  SearchQuery,
  SearchResult,
  ContextChangedEvent,
  SearchRequestEvent,
  WebRequestOptions,
  WebResponse,
  RequestOptions,
  BackendBlock,
  ManifestLocalData,
} from "./types";

export {
  PermissionStatus,
  PermissionErrorCode,
  HostErrorCode,
  ErrorCode,
  DEFAULT_TIMEOUT,
  TABLE_SEPARATOR,
  getTableName,
  isPermissionDeniedError,
  isPermissionPromptError,
  isPermissionError,
} from "./types";
export { HaexVaultSdkError } from "./types";
export type {
  FileChangeEvent,
  FileChangeType,
  FileChangePayload,
  SyncTablesUpdatedEvent,
  FilteredSyncTablesResult,
  ExtensionRuntimeMode,
  IdentityClaim,
  ClaimRequirement,
  SignedClaimPresentation,
} from "./types";

export {
  type ExternalRequestEvent,
  type ExternalRequest,
  type ExternalRequestPayload,
  type ExternalResponse,
  type ExternalRequestHandler,
  type AuthorizedClient,
  type BlockedClient,
  type RequestedExtension,
  type PendingAuthorization,
  type ExternalAuthDecision,
  type SessionAuthorization,
  ExternalConnectionState,
  ExternalConnectionErrorCode,
  type ExternalConnection,
  isExternalClientConnected,
  canExternalClientSendRequests,
} from "./types/external";

export {
  type SharedSpace,
  type SpaceMemberInfo,
  type SpaceMember,
  type SpaceKeyGrantInfo,
  type SpaceInvite,
  type SpaceAccessTokenInfo,
  type DecryptedSpace,
  type SyncBackendInfo,
} from "./types/spaces";

// Export event constants
export { HAEXTENSION_EVENTS, type HaextensionEvent, EXTERNAL_EVENTS, type ExternalEvent, SHELL_EVENTS, type ShellEvent, WEB_SOCKET_EVENTS, type WebSocketEvent, NOTIFICATION_EVENTS, type NotificationEvent, OPENER_EVENTS, type OpenerEvent, MAIL_EVENTS, type MailEvent, MODEL_JOB_EVENTS, type ModelJobEvent, PEERS_EVENTS, type PeersEvent } from './events';

// Export message type constants
export { HAEXSPACE_MESSAGE_TYPES, type HaexspaceMessageType } from './messages';

// Export Tauri command constants (for use in other projects like haex-vault)
export { TAURI_COMMANDS, type TauriCommand } from './commands';

// Export space command constants (for use in vault handler)
export { SPACE_COMMANDS, type SpaceCommand } from './commands/spaces';

// Export polyfill utilities for manual control if needed
export {
  installPolyfills,
  installLocalStoragePolyfill,
  installSessionStoragePolyfill,
  installCookiePolyfill,
  installHistoryPolyfill,
  installBaseTag,
} from './polyfills';

// Export config type only (utilities are Node.js-only and exported separately)
export type { HaextensionConfig } from './config';

// Export vault key crypto utilities
export {
  deriveKeyFromPassword,
  generateVaultKey,
  encryptString,
  decryptString,
  encryptVaultKey,
  decryptVaultKey,
  decryptVaultName,
  encryptCrdtData,
  decryptCrdtData,
  wrapKey,
  unwrapKey,
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from './crypto/vaultKey';

// Export user keypair crypto utilities
export {
  generateUserKeypairAsync,
  exportUserKeypairAsync,
  importUserPublicKeyAsync,
  importUserPrivateKeyAsync,
  importPublicKeyForKeyAgreementAsync,
  importPrivateKeyForKeyAgreementAsync,
  encryptPrivateKeyAsync,
  decryptPrivateKeyAsync,
  SIGNING_ALGO,
  KEY_AGREEMENT_ALGO,
  type UserKeypair,
  type ExportedUserKeypair,
} from './crypto/userKeypair';

// Export did:key identity utilities
export {
  publicKeyToDidKeyAsync,
  didKeyToPublicKeyAsync,
  generateIdentityAsync,
  base58btcEncode,
  base58btcDecode,
} from './crypto/didKey';

// Export space key crypto utilities
export {
  generateSpaceKey,
  encryptWithPublicKeyAsync,
  decryptWithPrivateKeyAsync,
  encryptSpaceNameAsync,
  decryptSpaceNameAsync,
  type SealedData,
} from './crypto/spaceKey';

// Export claim signing utilities
export {
  signClaimPresentationAsync,
  verifyClaimPresentationAsync,
} from './crypto/claims'

// Export record signing utilities
export {
  signRecordAsync,
  verifyRecordSignatureAsync,
  signSpaceChallengeAsync,
  verifySpaceChallengeAsync,
  type SignableRecord,
} from './crypto/recordSigning';

// Export passkey crypto utilities
export {
  generatePasskeyPairAsync,
  exportPublicKeyAsync,
  exportPrivateKeyAsync,
  exportPublicKeyCoseAsync,
  importPrivateKeyAsync,
  importPublicKeyAsync,
  signWithPasskeyAsync,
  verifyWithPasskeyAsync,
  generateCredentialId,
  exportKeyPairAsync,
  COSE_ALGORITHM,
  type CoseAlgorithm,
  type PasskeyKeyPair,
  type ExportedPasskeyKeyPair,
} from './crypto/passkey';

import { HaexVaultSdk } from "./client";
import type { HaexHubConfig } from "./types";

export function createHaexVaultSdk(
  config: HaexHubConfig = {}
) {
  return new HaexVaultSdk(config);
}
