import * as verify from '../src/index.js'

describe('Config', () => {
  beforeEach(() => {
    verify.resetConfig()
    verify.config({ secret: 'test' })
  })

  it('options:environment', () => {
    expect(verify.config()).toHaveProperty('environment', ['production'])

    verify.config({ environment: ['production'] })
    expect(verify.config()).toHaveProperty('environment', ['production'])

    verify.config({ environment: ['Production'] })
    expect(verify.config()).toHaveProperty('environment', ['production'])

    expect(() => {
      verify.config({ environment: ['production', 'production'] })
    }).toThrow()

    verify.config({ environment: 'production' })
    expect(verify.config()).toHaveProperty('environment', ['production'])

    verify.config({ environment: ['sandbox'] })
    expect(verify.config()).toHaveProperty('environment', ['sandbox'])

    expect(() => {
      verify.config({ environment: ['sandbox', 'sandbox'] })
    }).toThrow()

    expect(() => {
      verify.config({ environment: ['sandbox1'] })
    }).toThrow()

    verify.config({ environment: 'sandbox' })
    expect(verify.config()).toHaveProperty('environment', ['sandbox'])

    verify.config({ environment: ['sandbox', 'production'] })
    expect(verify.config()).toHaveProperty('environment', ['sandbox', 'production'])

    verify.config({ environment: ['production', 'sandbox'] })
    expect(verify.config()).toHaveProperty('environment', ['production', 'sandbox'])
  })

  it('options:extended', () => {
    expect(() => {
      verify.config({ extended: 'hello' })
    }).toThrow()
    expect(verify.config()).toHaveProperty('extended', false)
    verify.config({ extended: true })
    expect(verify.config()).toHaveProperty('extended', true)
    verify.config({ extended: false })
    expect(verify.config()).toHaveProperty('extended', false)
  })

  it('options:ignoreExpiredError', () => {
    expect(() => {
      verify.config({ ignoreExpiredError: 'hello' })
    }).toThrow()
    expect(verify.config()).toHaveProperty('ignoreExpiredError', false)
    verify.config({ ignoreExpiredError: true })
    expect(verify.config()).toHaveProperty('ignoreExpiredError', true)
    verify.config({ ignoreExpiredError: false })
    expect(verify.config()).toHaveProperty('ignoreExpiredError', false)
  })

  it('options:ignoreExpired', () => {
    expect(() => {
      verify.config({ ignoreExpired: 'hello' })
    }).toThrow()
    expect(verify.config()).toHaveProperty('ignoreExpired', true)
    verify.config({ ignoreExpired: false })
    expect(verify.config()).toHaveProperty('ignoreExpired', false)
    verify.config({ ignoreExpired: true })
    expect(verify.config()).toHaveProperty('ignoreExpired', true)
  })

  it('options:verbose', () => {
    expect(() => {
      verify.config({ verbose: 'hello' })
    }).toThrow()
    expect(verify.config()).toHaveProperty('verbose', false)
    verify.config({ verbose: true })
    expect(verify.config()).toHaveProperty('verbose', true)
    verify.config({ verbose: false })
    expect(verify.config()).toHaveProperty('verbose', false)
  })
})
