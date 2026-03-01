/**
 * Apple Receipt Verify - TypeScript Definitions
 * A modern JavaScript module for Apple In-App Purchase receipt validation
 */

/**
 * Environment for receipt validation
 */
export type Environment = 'production' | 'sandbox'

/**
 * Configuration options for the module
 */
export interface ConfigOptions {
  /**
   * Apple shared secret from App Store Connect
   */
  secret?: string

  /**
   * Validation environments: 'production', 'sandbox', or both
   * @default ['production']
   */
  environment?: Environment | Environment[]

  /**
   * Enable debug logging
   * @default false
   */
  verbose?: boolean

  /**
   * Include extended purchase information
   * @default false
   */
  extended?: boolean

  /**
   * Skip expired purchases in results
   * @default true
   */
  ignoreExpired?: boolean

  /**
   * Don't throw error for expired receipts
   * @default false
   */
  ignoreExpiredError?: boolean

  /**
   * Only include latest renewal transaction for subscriptions
   * @default false
   */
  excludeOldTransactions?: boolean

  /**
   * Include lifetime purchases in results
   * @default false
   */
  doNotRemoveNonSubscriptions?: boolean

  /**
   * Request timeout configuration
   */
  requestDefaults?: {
    timeout?: number
  }
}

/**
 * Validation options
 */
export interface ValidateOptions extends ConfigOptions {
  /**
   * Base64-encoded receipt data (required)
   */
  receipt: string

  /**
   * iOS vendor identifier (deprecated)
   */
  device?: string
}

/**
 * Purchased product information
 */
export interface PurchasedProduct {
  /**
   * App bundle identifier
   */
  bundleId: string

  /**
   * Transaction identifier
   */
  transactionId: string

  /**
   * Product identifier
   */
  productId: string

  /**
   * Purchase date (timestamp in milliseconds)
   */
  purchaseDate: number

  /**
   * Quantity purchased
   */
  quantity: number

  /**
   * Expiration date for subscriptions (timestamp in milliseconds)
   */
  expirationDate?: number

  /**
   * Whether this is a trial period (extended mode only)
   */
  isTrialPeriod?: boolean

  /**
   * Whether this is an introductory offer period (extended mode only)
   */
  isInIntroOfferPeriod?: boolean

  /**
   * Environment where the purchase was made (extended mode only)
   */
  environment?: string

  /**
   * Original purchase date (extended mode only, timestamp in milliseconds)
   */
  originalPurchaseDate?: number

  /**
   * Application version (extended mode only)
   */
  applicationVersion?: string

  /**
   * Original application version (extended mode only)
   */
  originalApplicationVersion?: string
}

/**
 * Apple receipt validation status codes
 */
export const ERROR_CODES: {
  /** The receipt validated successfully */
  readonly SUCCESS: 0

  /** The receipt is valid, but purchased nothing */
  readonly VALID_BUT_EMPTY: 2

  /** The App Store could not read the JSON object you provided */
  readonly INVALID_JSON: 21000

  /** The data in the receipt-data property was malformed or missing */
  readonly INVALID_RECEIPT_DATA: 21002

  /** The receipt could not be authenticated */
  readonly COULD_NOT_AUTHENTICATE: 21003

  /** The shared secret you provided does not match the shared secret on file for your account */
  readonly INVALID_SECRET: 21004

  /** The receipt server is not currently available */
  readonly UNAVAILABLE: 21005

  /** This receipt is valid but the subscription has expired */
  readonly EXPIRED_SUBSCRIPTION: 21006

  /** This receipt is from the test environment, but it was sent to the production environment for verification */
  readonly TEST_RECEIPT: 21007

  /** This receipt is from the production environment, but it was sent to the test environment for verification */
  readonly PROD_RECEIPT: 21008

  /** This receipt could not be authorized */
  readonly COULD_NOT_AUTHORIZE: 21010
}

/**
 * Error thrown when receipt is valid but contains no purchases
 */
export class EmptyError extends Error {
  constructor(message: string, extra?: any)
  name: string
  extra?: any
}

/**
 * Error thrown when Apple's validation service is unavailable
 */
export class ServiceUnavailableError extends Error {
  constructor(message: string, extra?: any)
  name: string
  extra?: any
  isRetryable?: boolean
  appleStatus?: number
}

/**
 * Initialize or reconfigure the module
 * @param options Configuration options
 */
export function config(options: ConfigOptions): void

/**
 * Get current configuration
 * @returns Current configuration object
 */
export function config(): ConfigOptions

/**
 * Reset configuration to defaults
 */
export function resetConfig(): void

/**
 * Validate an App Store receipt
 * @param options Validation options including the receipt data
 * @returns Promise that resolves to array of purchased products
 * @throws {EmptyError} When receipt is valid but contains no purchases
 * @throws {ServiceUnavailableError} When Apple's service is unavailable
 * @throws {Error} For other validation errors
 */
export function validate(options: ValidateOptions): Promise<PurchasedProduct[]>

/**
 * Extract purchase data from a receipt response
 * @param options Options containing the receipt response
 * @returns Promise that resolves to array of purchased products
 */
export function extract(options: { response: any } & ConfigOptions): Promise<PurchasedProduct[]>
