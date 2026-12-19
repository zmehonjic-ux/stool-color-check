-- Čita kodirane ulaze (jedan po liniji) i ispisuje nivo iz Lean modela (−1 = bez nivoa).
import Pravila
open Pravila

def odgovorIz : Nat → Odgovor | 0 => .da | 1 => .ne | 2 => .nesig | _ => .nema
def pitanja : List Pitanje := [.e_bleed, .e_vomit, .e_faint, .e_shock, .e_pain, .c_tar, .c_iron,
  .c_bism, .c_darkfood, .c_redfood, .c_thin, .c_jaund, .c_barium, .c_fat, .s_fever, .s_dehyd]
def kategorijeSve : List Kat := [.crna, .tamnocrvena, .crvena, .crvenkasta, .blijeda, .neodredjena,
  .zuta, .zelena, .plava, .smeda]

def dekodiraj (l : String) : Ulaz :=
  let v := (l.splitOn " ").map String.toNat!
  let g := fun i => v.getD i 0
  { odgovori := (pitanja.zipIdx).map (fun (q, i) => (q, odgovorIz (g i)))
    izvor := match g 16 with | 0 => .foto | 1 => .opis | _ => .nema
    kvalitet := match g 17 with | 0 => .dobar | 1 => .ogranicen | 2 => .nedovoljan | _ => .nema
    pokrivenost := match g 18 with | 0 => .nema | 1 => .djelimicna | 2 => .dovoljna | _ => .nepoznato
    oznaceno := g 19
    kategorije := (kategorijeSve.zipIdx).filterMap (fun (c, i) => if (g 20 >>> i) % 2 = 1 then some c else none)
    bristol := if g 21 = 0 then none else some (g 21)
    bol := if g 22 = 99 then none else some (g 22)
    sluz := g 23 = 1, gubitakTezine := g 24 = 1, tri_sedmice := g 25 = 1 }

def main : IO Unit := do
  let ulaz ← IO.getStdin
  let izlaz ← IO.getStdout
  repeat
    let l ← ulaz.getLine
    if l.isEmpty then break
    let n : Int := match odluci (dekodiraj l.trim) with | some n => n | none => -1
    izlaz.putStrLn (toString n)
