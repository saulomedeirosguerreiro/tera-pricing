import { beforeEach, describe, expect, it } from 'vitest'
import { readRecentProducts, recentProductIds, rememberRecentProduct } from './recentProducts'

beforeEach(() => localStorage.clear())

describe('recentProducts', () => {
  it('guarda até 5, mais recente primeiro, sem repetir, separado por empresa', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'b']) rememberRecentProduct('org1', id)
    expect(readRecentProducts('org1')).toEqual(['b', 'f', 'e', 'd', 'c'])
    expect(readRecentProducts('org2')).toEqual([])
  })

  it('ignora conteúdo inválido no armazenamento', () => {
    localStorage.setItem('tera:recentProducts:org1', '{oops')
    expect(readRecentProducts('org1')).toEqual([])
  })

  it('itens do documento (último primeiro) vêm antes do histórico', () => {
    expect(recentProductIds(['x', null, 'y', 'x'], ['z', 'y'])).toEqual(['x', 'y', 'z'])
  })
})
