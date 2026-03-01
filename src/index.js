import { z } from 'zod'

// Native implementation of uniqBy
function uniqBy (arr, key) {
  const seen = new Set()
  return arr.filter(item => {
    const value = item[key]
    if (seen.has(value)) {
      return false
    }
    seen.add(value)
    return true
  })
}

class EmptyError extends Error {
  constructor (message, extra) {
    super(message)
    this.name = this.constructor.name
    this.extra = extra
  }
}

class ServiceUnavailableError extends Error {
  constructor (message, extra) {
    super(message)
    this.name = this.constructor.name
    this.extra = extra
  }
}

const defaultPurchaseConfig = {
  verbose: false,
  extended: false,
  ignoreExpiredError: false,
  ignoreExpired: true,
  environment: ['production'],
  excludeOldTransactions: false
}

let purchaseConfig = structuredClone(defaultPurchaseConfig)

const VALIDATION = Object.freeze({
  SUCCESS: 0,
  FAILURE: 1,
  POSSIBLE_HACK: 2
})

function logDebug () {
  if (!console || !purchaseConfig.verbose) {
    return
  }
  console.log.apply(null, arguments)
}

function logWarn () {
  if (!console || !purchaseConfig.verbose) {
    return
  }
  console.warn.apply(null, arguments)
}

function logError () {
  if (!console || !purchaseConfig.verbose) {
    return
  }
  console.error.apply(null, arguments)
}

const ERROR_CODES = Object.freeze({
  /** The receipt validated successfully. */
  SUCCESS: 0,

  /** The receipt is valid, but purchased nothing. */
  VALID_BUT_EMPTY: 2,

  /** The App Store could not read the JSON object you provided. */
  INVALID_JSON: 21000,

  /** The data in the receipt-data property was malformed or missing. */
  INVALID_RECEIPT_DATA: 21002,

  /** The receipt could not be authenticated. */
  COULD_NOT_AUTHENTICATE: 21003,

  /** The shared secret you provided does not match the shared secret on file for your account. */
  INVALID_SECRET: 21004,

  /** The receipt server is not currently available. */
  UNAVAILABLE: 21005,

  /** This receipt is valid but the subscription has expired. When this status code is returned to your server, the receipt data is also decoded and returned as part of the response.
     Only returned for iOS 6 style transaction receipts for auto-renewable subscriptions. */
  EXPIRED_SUBSCRIPTION: 21006,

  /** This receipt is from the test environment, but it was sent to the production environment for verification. Send it to the test environment instead. */
  TEST_RECEIPT: 21007,

  /** This receipt is from the production environment, but it was sent to the test environment for verification. Send it to the production environment instead. */
  PROD_RECEIPT: 21008,

  /** This receipt could not be authorized. Treat this the same as if a purchase was never made. */
  COULD_NOT_AUTHORIZE: 21010,
})

const errorMap = Object.freeze({
  21000: 'The App Store could not read the JSON object you provided.',
  21002: 'The data in the receipt-data property was malformed.',
  21003: 'The receipt could not be authenticated.',
  21004: 'The shared secret you provided does not match the shared secret on file for your account.',
  21005: 'The receipt server is not currently available.',
  21006: 'This receipt is valid but the subscription has expired. When this status code is returned to your server, the receipt data is also decoded and returned as part of the response.',
  21007: 'This receipt is a sandbox receipt, but it was sent to the production service for verification.',
  21008: 'This receipt is a production receipt, but it was sent to the sandbox service for verification.',
  2: 'The receipt is valid, but purchased nothing.',
  21010: 'This receipt could not be authorized. Treat this the same as if a purchase was never made.',
})

const REC_KEYS = Object.freeze({
  IN_APP: 'in_app',
  LRI: 'latest_receipt_info',
  BUNDLE_ID: 'bundle_id',
  TRANSACTION_ID: 'transaction_id',
  ORIGINAL_TRANSACTION_ID: 'original_transaction_id',
  PRODUCT_ID: 'product_id',
  PURCHASE_DATE: 'purchase_date',
  PURCHASE_DATE_MS: 'purchase_date_ms',
  EXPIRES_DATE_MS: 'expires_date_ms',
  EXPIRES_DATE: 'expires_date',
  PREORDER_DATE: 'preorder_date',
  PREORDER_DATE_MS: 'preorder_date_ms',
})

const sandboxHost = 'sandbox.itunes.apple.com'
const liveHost = 'buy.itunes.apple.com'
const path = '/verifyReceipt'
let initialized = false

function isValidConfigKey (key) {
  return ['secret', 'ignoreExpired', 'environment', 'verbose', 'extended', 'ignoreExpiredError', 'excludeOldTransactions'].indexOf(key) >= 0
}

function readConfig (configIn) {
  purchaseConfig = {}
  Object.keys(configIn).forEach(function (key) {
    if (isValidConfigKey(key)) {
      purchaseConfig[key] = configIn[key]
    } else {
      logWarn('Unsupported node-apple-receipt-verify option "' + key + '" found')
    }
  })
}

const environmentSchema = z.union([
  z.array(z.string()).min(1).max(2).refine(
    (arr) => {
      const normalized = arr.map(v => v.toLowerCase())
      return normalized.every(v => v === 'production' || v === 'sandbox')
    },
    { message: 'Invalid environment value' }
  ).refine(
    (arr) => {
      const normalized = arr.map(v => v.toLowerCase())
      return new Set(normalized).size === normalized.length
    },
    { message: 'Duplicate environment values' }
  ),
  z.string().refine(
    (v) => v.toLowerCase() === 'production' || v.toLowerCase() === 'sandbox',
    { message: 'Invalid environment value' }
  )
]).optional()

const requestDefaultsSchema = z.object({
  timeout: z.number().min(1).optional()
}).optional()

const configSchema = z.object({
  verbose: z.boolean({ message: '"verbose" must be a boolean' }).optional(),
  extended: z.boolean({ message: '"extended" must be a boolean' }).optional(),
  secret: z.string({ message: '"secret" must be a string' }).optional(),
  ignoreExpiredError: z.boolean({ message: '"ignoreExpiredError" must be a boolean' }).optional(),
  ignoreExpired: z.boolean({ message: '"ignoreExpired" must be a boolean' }).optional(),
  environment: environmentSchema,
  excludeOldTransactions: z.boolean({ message: '"excludeOldTransactions" must be a boolean' }).optional(),
  requestDefaults: requestDefaultsSchema
})

const validateSchema = z.object({
  verbose: z.boolean({ message: '"verbose" must be a boolean' }).optional(),
  receipt: z.string({ message: '"receipt" must be a string' }).regex(/^[A-Za-z0-9+/]*={0,2}$/, '"receipt" must be a valid base64 string'),
  device: z.string({ message: '"device" must be a string' }).regex(/^[A-Za-z0-9]{8}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{12}$/).optional(),
  secret: z.string({ message: '"secret" must be a string' }).optional(),
  environment: environmentSchema,
  extended: z.boolean({ message: '"extended" must be a boolean' }).optional(),
  ignoreExpiredError: z.boolean({ message: '"ignoreExpiredError" must be a boolean' }).optional(),
  ignoreExpired: z.boolean({ message: '"ignoreExpired" must be a boolean' }).optional(),
  excludeOldTransactions: z.boolean({ message: '"excludeOldTransactions" must be a boolean' }).optional(),
  requestDefaults: requestDefaultsSchema
})

async function validatePurchase (receipt, options) {
  const prodPath = 'https://' + liveHost + path
  const sandboxPath = 'https://' + sandboxHost + path
  let status
  let validatedData
  let isValid = false
  const content = { 'receipt-data': receipt }

  if (options.secret) {
    content.password = purchaseConfig.secret
  }

  if (options.excludeOldTransactions) {
    content['exclude-old-transactions'] = true
  }

  if (options.secret) {
    content.password = options.secret
  }

  logDebug(
    '<Apple> Validation data:',
    Object.fromEntries(
      Object.entries(content).map(([key, value]) => [
        key,
        key === 'password' ? '******' : value
      ])
    )
  )

  function detectBool (s) {
    if (typeof s === 'boolean') {
      return s
    } else if (typeof s === 'string') {
      s = s.toLowerCase()
      if (s === 'true') {
        return true
      }
      const n = parseInt(s)
      return !isNaN(n) && (n !== 0)
    } else if (typeof s === 'number') {
      return !isNaN(s) && (s !== 0)
    }
    return false
  }

  const isRetryable = (data) => {
    return detectBool(data['is-retryable'])
  }

  const tryProd = async () => {
    if (isValid) {
      return
    }
    logDebug('<Apple> Try validate against production:', prodPath)
    try {
      const data = await sendRequest(prodPath, content)
      logDebug('<Apple>', prodPath, 'validation response:', data)

      // apple responded with error
      if (data.status > 0 && data.status !== 21007 && data.status !== 21002 && (!options.ignoreExpiredError || data.status !== 21006)) {
        logDebug(prodPath, 'failed:', data)
        status = data.status
        const emsg = errorMap[status] || ('Receipt validation status = ' + status)
        const err = new Error(emsg)
        err.data = data
        validatedData = {
          status,
          message: emsg
        }
        err.appleStatus = status
        err.isRetryable = isRetryable(data)
        throw err
      }

      // try sandbox...
      if (data.status === 21007 || data.status === 21002) {
        validatedData = data
        return
      }
      logDebug('<Apple> Production validation successful:', data)
      // production validated
      data.environment = data.environment || 'production'
      validatedData = data
      isValid = true
    } catch (error) {
      logDebug('<Apple>', prodPath, 'failed:', error, error.data)
      if (!error.data) {
        error.data = {}
      }
      // 1 is unknown
      status = error.data.status || 1
      if (!validatedData) {
        validatedData = {
          status,
          message: errorMap[status] || 'Unknown',
        }
      }
      error.appleStatus = status
      error.isRetryable = isRetryable(error.data)
      throw error
    }
  }

  const trySandbox = async () => {
    if (isValid) {
      return
    }
    logDebug('<Apple> Try validate against sandbox:', sandboxPath)
    try {
      const data = await sendRequest(sandboxPath, content)
      logDebug('<Apple>', sandboxPath, 'validation response:', data)

      if (data.status > 0 && (!options.ignoreExpiredError || data.status !== 21006)) {
        logDebug('<Apple>', sandboxPath, 'failed:', data)
        status = data.status
        const emsg = errorMap[status] || 'Unknown'
        const err = new Error(emsg)
        err.data = data
        validatedData = {
          status,
          message: emsg
        }
        err.appleStatus = status
        err.isRetryable = isRetryable(data)
        throw err
      }
      logDebug('<Apple> Sandbox validation successful:', data)
      // sandbox validated
      data.environment = data.environment || 'sandbox'
      validatedData = data
    } catch (error) {
      error.data = error.data || {}
      logDebug('<Apple>', sandboxPath, 'failed:', error, error.data)
      // 1 is unknown
      status = error.data.status || 1
      validatedData = {
        status,
        message: errorMap[status] || ('Receipt validation status = ' + status)
      }
      error.appleStatus = status
      error.isRetryable = isRetryable(error.data)
      throw error
    }
  }

  const tasks = options.environment.reduce(function (t, e) {
    if (e === 'production') {
      t.push(tryProd)
    } else {
      t.push(trySandbox)
    }
    return t
  }, [])

  for (const task of tasks) {
    try {
      await task()
      if (isValid || validatedData) {
        break
      }
    } catch (error) {
      if (task === tasks[tasks.length - 1]) {
        throw error
      }
    }
  }

  return validatedData
}

function getEnvironment (value) {
  value = (value || 'production').toLowerCase()
  if (value === 'prod') {
    value = 'production'
  }
  return value
}

function getPurchaseData (purchase, options) {
  if (!purchase || !purchase.receipt) {
    return null
  }

  const data = []
  let pendingRenewalInfo

  if (purchase.pending_renewal_info) {
    pendingRenewalInfo = purchase.pending_renewal_info
  }

  if (purchase.receipt[REC_KEYS.IN_APP]) {
    // iOS 6+
    const tids = {}
    let list = purchase.receipt[REC_KEYS.IN_APP]
    const lri = purchase[REC_KEYS.LRI]
    if (lri && Array.isArray(lri)) {
      list = list.concat(lri)
    }

    for (let i = 0, len = list.length; i < len; i++) {
      const item = list[i]

      const tid = item[REC_KEYS.TRANSACTION_ID]
      const pdate = parseInt(item[REC_KEYS.PURCHASE_DATE_MS], 10)
      const exp = getSubscriptionExpireDate(item)
      const pur = getSubscriptionPurchaseDate(item)
      let index = data.length

      if (options && options.ignoreExpired && exp && Date.now() - exp >= 0) {
        // we are told to ignore expired item and it is expired
        continue
      }

      if (tids[tid] && tids[tid].time < pdate) {
        // avoid duplicate and keep the latest
        index = tids[tid].index
      }

      tids[tid] = { time: pdate, index: data.length }
      data[index] = {
        transactionId: item[REC_KEYS.TRANSACTION_ID],
        originalTransactionId: item[REC_KEYS.ORIGINAL_TRANSACTION_ID],
        bundleId: purchase.receipt[REC_KEYS.BUNDLE_ID],
        productId: item[REC_KEYS.PRODUCT_ID],
        purchaseDate: pur,
        expirationDate: exp,
        quantity: parseInt(item.quantity, 10),
        web_order_line_item_id: item.web_order_line_item_id,
        webOrderLineItemId: item.web_order_line_item_id,
      }

      const preorderDate = getPreorderDate(purchase.receipt)
      if (preorderDate) {
        data[index].preorderDate = preorderDate
      }

      if (options.extended) {
        if (typeof item.promotional_offer_id === 'string') {
          data[index].promotionalOfferId = item.promotional_offer_id
        }

        data[index].isTrialPeriod = item.is_trial_period === 'true'
        data[index].isInIntroOfferPeriod = item.is_in_intro_offer_period === 'true'

        data[index].environment = getEnvironment(purchase.environment)
        data[index].originalPurchaseDate = getDate(item, 'original_purchase_date_ms', 'original_purchase_date')
        data[index].applicationVersion = purchase.receipt.application_version
        data[index].originalApplicationVersion = purchase.receipt.original_application_version
        data[index].appAccountToken = purchase.receipt.app_account_token || item.app_account_token

        if (typeof item.cancellation_date_ms === 'string' || typeof item.cancellation_date === 'string') {
          data[index].cancellationDate = getDate(item, 'cancellation_date_ms', 'cancellation_date')
          if (typeof item.cancellation_reason === 'string') {
            data[index].cancellationReason = item.cancellation_reason
          }
        }

        if (pendingRenewalInfo) {
          data[index].pendingRenewalInfo = pendingRenewalInfo
        }
      }
    }
    return data
  }

  // old and will be deprecated by Apple
  const r = {
    bundleId: purchase.receipt[REC_KEYS.BUNDLE_ID] || purchase.receipt.bid,
    transactionId: purchase.receipt[REC_KEYS.TRANSACTION_ID],
    originalTransactionId: purchase.receipt[REC_KEYS.ORIGINAL_TRANSACTION_ID],
    productId: purchase.receipt[REC_KEYS.PRODUCT_ID],
    purchaseDate: parseInt(purchase.receipt[REC_KEYS.PURCHASE_DATE_MS]),
    quantity: parseInt(purchase.receipt.quantity, 10),
    expirationDate: getSubscriptionExpireDate(purchase.receipt),
    web_order_line_item_id: purchase.receipt.web_order_line_item_id,
    webOrderLineItemId: purchase.receipt.web_order_line_item_id,
  }

  const preorderDate = getPreorderDate(purchase.receipt)
  if (preorderDate) {
    r.preorderDate = preorderDate
  }

  if (!(options && options.ignoreExpired && r.expirationDate && Date.now() >= r.expirationDate)) {
    if (options.extended) {
      const item = purchase.receipt

      r.isTrialPeriod = item.is_trial_period === 'true'
      r.isInIntroOfferPeriod = item.is_in_intro_offer_period === 'true'

      r.environment = getEnvironment(purchase.environment)
      r.originalPurchaseDate = getDate(item, 'original_purchase_date_ms', 'original_purchase_date')
      r.applicationVersion = item.application_version || item.bvrs
      r.originalApplicationVersion = item.original_application_version || '1.0'
      r.appAccountToken = item.app_account_token

      if (typeof item.cancellation_date === 'string') {
        r.cancellationDate = getDate(item, 'cancellation_date_ms', 'cancellation_date')
        if (typeof item.cancellation_reason === 'string') {
          r.cancellationReason = item.cancellation_reason
        } else if (typeof purchase.cancellation_reason === 'string') {
          r.cancellationReason = purchase.cancellation_reason
        }
      }

      if (pendingRenewalInfo) {
        r.pendingRenewalInfo = pendingRenewalInfo
      } else {
        if (typeof purchase.auto_renew_status !== 'undefined') {
          r.pendingRenewalInfo = [{
            auto_renew_status: purchase.auto_renew_status.toString(),
            autoRenewStatus: purchase.auto_renew_status.toString(),
            product_id: purchase.auto_renew_product_id,
            productId: purchase.auto_renew_product_id
          }]
        }
      }
    }

    data.push(r)
  }

  return data
}

function getDate (data, msKey, key) {
  if (data[msKey]) {
    return parseInt(data[msKey], 10)
  }
  if (data[key]) {
    if (/^\d+$/.test(data[key])) {
      return parseInt(data[key], 10)
    } else {
      return Math.ceil((new Date(data[key])).getTime() / 1000)
    }
  }
  return 0
}

function getSubscriptionExpireDate (data) {
  return getDate(data, REC_KEYS.EXPIRES_DATE_MS, REC_KEYS.EXPIRES_DATE)
}

function getPreorderDate (data) {
  return getDate(data, REC_KEYS.PREORDER_DATE_MS, REC_KEYS.PREORDER_DATE)
}

function getSubscriptionPurchaseDate (data) {
  return getDate(data, REC_KEYS.PURCHASE_DATE_MS, REC_KEYS.PURCHASE_DATE)
}

async function sendRequest (url, content) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(content)
  })

  const text = await response.text()
  let json

  try {
    json = JSON.parse(text)
  } catch (e) {
    logError('Apple Receipt Validation statusCode=', response.status, 'response=', text)

    if (response.status >= 500 && response.status < 600) {
      const cleanText = text
        .replace(/<.+?>/gi, '')
        .replace(/http\/[0-9.]+/i, '')
        .trim()
      throw new ServiceUnavailableError(cleanText || text)
    }

    throw e
  }

  return json
}

function isValidated (response) {
  if (response && response.status === VALIDATION.SUCCESS) {
    return true
  }
  return false
}

function resetConfig () {
  purchaseConfig = structuredClone(defaultPurchaseConfig)
}

function config (options) {
  if (arguments.length === 0) {
    return structuredClone(purchaseConfig)
  }

  options = options || {}

  const result = configSchema.safeParse(options)
  if (!result.success) {
    throw new Error(result.error.issues[0].message)
  }

  if (typeof options.environment === 'string') {
    options.environment = [options.environment.toLowerCase()]
  } else if (Array.isArray(options.environment)) {
    options.environment = options.environment.map(e => e.toLowerCase())
  }

  options = Object.assign({}, defaultPurchaseConfig, purchaseConfig, options)

  readConfig(options)

  initialized = true
}

async function extract (options) {
  options = structuredClone(options)
  return getPurchaseData(options.response, options)
}

async function validate (options) {
  const result = validateSchema.safeParse(options)
  if (!result.success) {
    throw new Error(result.error.issues[0].message)
  }

  if (typeof options.environment === 'string') {
    options.environment = [options.environment.toLowerCase()]
  } else if (Array.isArray(options.environment)) {
    options.environment = options.environment.map(e => e.toLowerCase())
  }

  options = Object.assign({}, purchaseConfig, structuredClone(options))

  if (options.environment && options.environment.length === 2 &&
      options.environment[0] === 'sandbox' &&
      options.environment[1] === 'production'
  ) {
    options.environment = ['production', 'sandbox']
  }

  if (!initialized) {
    throw new Error('Module not initialized')
  }

  const response = await validatePurchase(options.receipt, options)

  if (isValidated(response)) {
    const purchasedProducts = getPurchaseData(response, options)
    const dirtySubscriptions = purchasedProducts.filter(function (p) { return !!options.doNotRemoveNonSubscriptions || (p.expirationDate != null) })
    return uniqBy(dirtySubscriptions, 'transactionId')
  } else if (response.status === 21006 && options.ignoreExpiredError) {
    const purchasedProducts = getPurchaseData(response, options)
    const dirtySubscriptions = purchasedProducts.filter(function (p) { return !!options.doNotRemoveNonSubscriptions || (p.expirationDate != null) })
    return uniqBy(dirtySubscriptions, 'transactionId')
  } else {
    throw new Error('failed to validate purchase')
  }
}

export {
  ERROR_CODES,
  EmptyError,
  ServiceUnavailableError,
  resetConfig,
  config,
  extract,
  validate
}
