/**
 * Shared types and enums for the NEFERTUM Firebase client.
 * Kept free of Firebase SDK value imports so Auth/entry and lazy Firestore
 * chunks stay strictly acyclic.
 */

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface PatronSummary {
  uid: string;
  name: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  photoURL: string;
  phone: string;
  preferredCity: string;
  preferredAddress: string;
  preferredZone: 'inside_dhaka' | 'outside_dhaka';
  theme: 'light' | 'dark';
  provider: 'firebase';
  role: 'customer' | 'admin';
}
