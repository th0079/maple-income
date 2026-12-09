import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PETS } from '@shared/attendance'
import { PetArt } from './petArt'

describe('펫 그림', () => {
  it('모든 펫에 제 그림이 있다 (그림이 없으면 달팽이로 보인다)', () => {
    const snail = renderToStaticMarkup(<PetArt petId="snail" />)
    const markups = PETS.map((pet) => renderToStaticMarkup(<PetArt petId={pet.id} />))
    for (const [index, pet] of PETS.entries()) {
      if (pet.id !== 'snail') expect(markups[index], pet.id).not.toBe(snail)
    }
    expect(new Set(markups).size).toBe(PETS.length)
  })

  it('모든 펫이 눈을 깜빡인다', () => {
    for (const pet of PETS) {
      const markup = renderToStaticMarkup(<PetArt petId={pet.id} />)
      expect(markup, pet.id).not.toMatch(/NaN|undefined|Infinity/)
      expect(markup, pet.id).toContain('pet-eye')
      // 눈 그룹 안에 또 눈 그룹이 있으면 깜빡임이 두 번 겹친다
      for (const group of markup.split('class="pet-eye"').slice(1)) {
        expect(group.split('</g>')[0], pet.id).not.toContain('pet-eye')
      }
    }
  })
})
