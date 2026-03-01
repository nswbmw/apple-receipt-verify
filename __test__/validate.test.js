import nock from 'nock'
import * as verify from '../src/index.js'

function expiredReceiptResponse () {
  return {
    auto_renew_status: 0,
    latest_expired_receipt_info: {
      original_purchase_date_pst: '2018-05-18 06:11:12 America/Los_Angeles',
      quantity: '1',
      unique_vendor_identifier: 'A112340D-26DD-4FEA-BE40-F0B8E168EB1C',
      bvrs: '1.18.100',
      expires_date_formatted: '2018-05-28 13:11:11 Etc/GMT',
      is_in_intro_offer_period: 'false',
      purchase_date_ms: '1526908271000',
      expires_date_formatted_pst: '2018-05-28 06:11:11 America/Los_Angeles',
      is_trial_period: 'false',
      item_id: '3540212492',
      unique_identifier: 'e13580ab6223217d302770b670723ac430e12345',
      original_transaction_id: '250000287737863',
      expires_date: '1527513071000',
      app_item_id: '1200776424',
      transaction_id: '250003338696952',
      web_order_line_item_id: '250000091943118',
      bid: 'com.myapp',
      app_account_token: '1',
      product_id: 'com.myapp.product',
      purchase_date: '2018-05-21 13:11:11 Etc/GMT',
      original_purchase_date: '2018-05-18 13:11:12 Etc/GMT',
      purchase_date_pst: '2018-05-21 06:11:11 America/Los_Angeles',
      original_purchase_date_ms: '1526649072000'
    },
    status: 21006,
    auto_renew_product_id: 'com.myapp.product',
    receipt: {
      original_purchase_date_pst: '2018-05-18 06:11:12 America/Los_Angeles',
      quantity: '1',
      unique_vendor_identifier: 'A112340D-26DD-4FEA-BE40-F0B8E168EB1C',
      bvrs: '1.18.100',
      expires_date_formatted: '2018-05-21 13:11:11 Etc/GMT',
      is_in_intro_offer_period: 'false',
      purchase_date_ms: '1526649071000',
      expires_date_formatted_pst: '2018-05-21 06:11:11 America/Los_Angeles',
      is_trial_period: 'true',
      item_id: '3540212492',
      unique_identifier: 'e13580ab6223217d302770b670723ac430e12345',
      original_transaction_id: '250000287737863',
      expires_date: '1526908271000',
      app_item_id: '1200776424',
      transaction_id: '250000287737863',
      web_order_line_item_id: '251200091943117',
      app_account_token: '1',
      version_external_identifier: '826299857',
      product_id: 'com.myapp.product',
      purchase_date: '2018-05-18 13:11:11 Etc/GMT',
      original_purchase_date: '2018-05-18 13:11:12 Etc/GMT',
      purchase_date_pst: '2018-05-18 06:11:11 America/Los_Angeles',
      bid: 'com.myapp',
      original_purchase_date_ms: '1526649072000'
    },
    expiration_intent: '1',
    is_in_billing_retry_period: '0'
  }
}

function expiredReceiptData (extended = false) {
  const info = [
    {
      bundleId: 'com.myapp',
      transactionId: '250000287737863',
      originalTransactionId: '250000287737863',
      productId: 'com.myapp.product',
      purchaseDate: 1526649071000,
      quantity: 1,
      expirationDate: 1526908271000,
      webOrderLineItemId: '251200091943117',
      web_order_line_item_id: '251200091943117',
    }
  ]
  if (extended) {
    info[0] = Object.assign(info[0], {
      applicationVersion: '1.18.100',
      bundleId: 'com.myapp',
      environment: 'production',
      isTrialPeriod: true,
      isInIntroOfferPeriod: false,
      originalApplicationVersion: '1.0',
      originalPurchaseDate: 1526649072000,
      originalTransactionId: '250000287737863',
      appAccountToken: '1',
      pendingRenewalInfo: [
        {
          auto_renew_status: '0',
          autoRenewStatus: '0',
          product_id: 'com.myapp.product',
          productId: 'com.myapp.product',
        }
      ]
    })
  }
  return info
}

describe('Queries', () => {
  const liveHost = 'https://buy.itunes.apple.com'
  const sandboxHost = 'https://sandbox.itunes.apple.com'

  const setupStatusTest = (environment, code, message) => {
    it(`Should fail for status ${code} in ${JSON.stringify(environment)}`, async () => {
      const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: code })
      const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: code })

      await expect(verify.validate({ environment, receipt: 'YWJjMTIzIT8kKiYoKSctPUB+' })).rejects.toThrow(message || 'failed to validate purchase')

      expect(environment.indexOf('production') >= 0 ? liveScope.isDone() : !liveScope.isDone()).toBe(true)
      expect(environment.indexOf('sandbox') >= 0 ? sandboxScope.isDone() : !sandboxScope.isDone()).toBe(true)
    })
  }

  beforeAll(() => {
    nock.disableNetConnect()
  })

  afterAll(() => {
    nock.enableNetConnect()
  })

  beforeEach(() => {
    verify.resetConfig()
    verify.config({ secret: 'test' })
  })

  afterEach(() => {
    nock.cleanAll()
  })

  it('Should fail if invalid receipt', async () => {
    await expect(verify.validate({ receipt: '---+' })).rejects.toThrow('"receipt" must be a valid base64 string')
  })

  it('Should fail if invalid excludeOldTransactions', async () => {
    await expect(verify.validate({ receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', excludeOldTransactions: 1 })).rejects.toThrow('"excludeOldTransactions" must be a boolean')
  })

  it('Should fail if invalid ignoreExpired', async () => {
    await expect(verify.validate({ receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpired: 1 })).rejects.toThrow('"ignoreExpired" must be a boolean')
  })

  it('Should fail if invalid ignoreExpiredError', async () => {
    await expect(verify.validate({ receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: 1 })).rejects.toThrow('"ignoreExpiredError" must be a boolean')
  })

  it('Should fail if invalid extended', async () => {
    await expect(verify.validate({ receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', extended: 1 })).rejects.toThrow('"extended" must be a boolean')
  })

  it('Should fail if invalid secret', async () => {
    await expect(verify.validate({ receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', secret: 1 })).rejects.toThrow('"secret" must be a string')
  })

  setupStatusTest(['production'], 21000, 'The App Store could not read the JSON object you provided.')
  setupStatusTest(['sandbox'], 21000, 'The App Store could not read the JSON object you provided.')
  setupStatusTest(['production'], 21002)
  setupStatusTest(['sandbox'], 21002, 'The data in the receipt-data property was malformed.')
  setupStatusTest(['production'], 21003, 'The receipt could not be authenticated.')
  setupStatusTest(['sandbox'], 21003, 'The receipt could not be authenticated.')
  setupStatusTest(['production'], 21004, 'The shared secret you provided does not match the shared secret on file for your account.')
  setupStatusTest(['sandbox'], 21004, 'The shared secret you provided does not match the shared secret on file for your account.')
  setupStatusTest(['production'], 21005, 'The receipt server is not currently available.')
  setupStatusTest(['sandbox'], 21005, 'The receipt server is not currently available.')
  setupStatusTest(['production'], 21006, 'This receipt is valid but the subscription has expired. When this status code is returned to your server, the receipt data is also decoded and returned as part of the response.')
  setupStatusTest(['sandbox'], 21006, 'This receipt is valid but the subscription has expired. When this status code is returned to your server, the receipt data is also decoded and returned as part of the response.')
  setupStatusTest(['production'], 21007)
  setupStatusTest(['sandbox'], 21007, 'This receipt is a sandbox receipt, but it was sent to the production service for verification.')
  setupStatusTest(['production'], 21008, 'This receipt is a production receipt, but it was sent to the sandbox service for verification.')
  setupStatusTest(['sandbox'], 21008, 'This receipt is a production receipt, but it was sent to the sandbox service for verification.')
  setupStatusTest(['production'], 2, 'The receipt is valid, but purchased nothing.')
  setupStatusTest(['sandbox'], 2, 'The receipt is valid, but purchased nothing.')

  it('Should fail on expired receipt if ignoreExpiredError is false', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+' })).rejects.toThrow('This receipt is valid but the subscription has expired. When this status code is returned to your server, the receipt data is also decoded and returned as part of the response.')

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed on expired receipt if ignoreExpiredError is true', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true })).resolves.toEqual([])

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed on expired receipt if ignoreExpiredError is true, extended is true', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true, ignoreExpired: false, extended: true })).resolves.toEqual(expiredReceiptData(true))

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed on expired receipt if ignoreExpiredError is true, ignoreExpired is false', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true, ignoreExpired: false })).resolves.toEqual(expiredReceiptData())

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed on expired receipt if ignoreExpiredError is true, ignoreExpired is false, excludeOldTransactions is true', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+' && body['exclude-old-transactions'] === true).reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true, ignoreExpired: false, excludeOldTransactions: true })).resolves.toEqual(expiredReceiptData())

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed and return simple purchases (extended = false)', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+' && body['exclude-old-transactions'] === true).reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true, ignoreExpired: false, excludeOldTransactions: true })).resolves.toEqual(expiredReceiptData())

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed and return extended purchases (extended = true)', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+' && body['exclude-old-transactions'] === true).reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true, ignoreExpired: false, excludeOldTransactions: true, extended: true })).resolves.toEqual(expiredReceiptData(true))

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })

  it('Should succeed and return empty purchases (extended = false, ignoreExpired: true)', async () => {
    const liveScope = nock(liveHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, expiredReceiptResponse())

    const sandboxScope = nock(sandboxHost).post('/verifyReceipt', body => body['receipt-data'] === 'YWJjMTIzIT8kKiYoKSctPUB+').reply(200, { status: -1 })

    await expect(verify.validate({ environment: ['production'], receipt: 'YWJjMTIzIT8kKiYoKSctPUB+', ignoreExpiredError: true, ignoreExpired: true })).resolves.toEqual([])

    expect(liveScope.isDone()).toBe(true)
    expect(sandboxScope.isDone()).toBe(false)
  })
})
