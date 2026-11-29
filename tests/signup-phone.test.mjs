import test from 'node:test'
import assert from 'node:assert/strict'
import { signupLocalPhone, signupPhone } from '../lib/signup-phone.mjs'

test('public Sofia signup accepts local, national or pasted international Bulgarian numbers once',()=>{
  for(const value of ['881234567','088 123 45 67','+359 (88) 123-4567','00359881234567','359881234567'])
    assert.equal(signupPhone(value),'+359881234567',value)
  assert.equal(signupPhone('02 123 4567'),'+35921234567')
  assert.equal(signupLocalPhone('+359881234567'),'881234567')
  for(const value of ['', '+359', '881234', '1234567890', '+442012345678', '0033 881234567','+35988extension'])
    assert.equal(signupPhone(value),'',value)
})
