import { describe, expect, it } from 'vitest'
import { companyFile, isCompanyFile, takeCompany } from './company'
import { defaultSettings } from './store'

const LOGO = 'data:image/png;base64,AAAA'

describe('the company’s details', () => {
  it('go into a file and come out in someone else’s settings', () => {
    const a = defaultSettings()
    Object.assign(a.company, { name: 'Volt & Sons', phone: '01234 567890', logo: LOGO })
    const file = JSON.parse(JSON.stringify(companyFile(a.company)))
    expect(isCompanyFile(file)).toBe(true)
    const b = defaultSettings()
    b.company.website = 'www.example.co.uk'
    takeCompany(b, file.company)
    expect(b.company).toMatchObject({ name: 'Volt & Sons', phone: '01234 567890', logo: LOGO, website: 'www.example.co.uk' })
  })
  it('leave alone what is filled in already, where they are only there to start from', () => {
    const s = defaultSettings()
    s.company.name = 'Mine'
    takeCompany(s, { name: 'Theirs', logo: LOGO }, true)
    expect(s.company).toMatchObject({ name: 'Mine', logo: LOGO })
  })
  it('take a picture only from the file itself', () => {
    const s = defaultSettings()
    takeCompany(s, { logo: 'https://example.com/logo.png', name: 7, colour: 'red' })
    expect(s.company.logo).toBe('')
    expect(s.company.name).toBe('')
    expect(s.company).not.toHaveProperty('colour')
  })
})
