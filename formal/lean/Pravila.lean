/-!
# Formalni model pravila upućivanja (`app/js/rules.js`, RULES_VERSION 2.0.3)

Ovaj fajl prepisuje dio funkcije `decide` iz `rules.js` koji određuje **nivo** preporuke
(0–4 ili „bez nivoa“) i dokazuje bezbjednosna svojstva tih pravila za **sve** moguće ulaze.

Model obuhvata samo nivo. Tekstualni razlozi, napomene, `kind` i `provisional` nisu modelovani,
jer ne mijenjaju nivo. Da model odgovara JavaScript kodu provjerava se diferencijalnim testom
(`tools/diff-test.mjs`), koji poredi Lean model i `decide` na nasumičnim ulazima.

Ovo je provjera logike pravila, ne klinička validacija.
-/

namespace Pravila

/-! ## Ulazi -/

inductive Odgovor | da | ne | nesig | nema
deriving Repr, DecidableEq

inductive Pitanje
  | e_bleed | e_vomit | e_faint | e_shock | e_pain
  | c_tar | c_iron | c_bism | c_darkfood | c_redfood | c_thin | c_jaund | c_barium | c_fat
  | s_fever | s_dehyd
deriving Repr, DecidableEq

/-- Hitni simptomi (`EMERGENCY`). -/
def hitna : List Pitanje := [.e_bleed, .e_vomit, .e_faint, .e_shock, .e_pain]

inductive Kat
  | crna | tamnocrvena | crvena | crvenkasta | blijeda | neodredjena | zuta | zelena | plava | smeda
deriving Repr, DecidableEq

/-- Moguća krv (`isSus`). -/
def Kat.sus : Kat → Bool
  | .crna | .tamnocrvena | .crvena | .crvenkasta => true
  | _ => false

inductive Izvor | foto | opis | nema deriving Repr, DecidableEq
inductive Kvalitet | dobar | ogranicen | nedovoljan | nema deriving Repr, DecidableEq
inductive Pokrivenost | nema | djelimicna | dovoljna | nepoznato deriving Repr, DecidableEq

structure Ulaz where
  odgovori : List (Pitanje × Odgovor) := []
  izvor : Izvor := .nema
  kvalitet : Kvalitet := .nema
  pokrivenost : Pokrivenost := .nepoznato
  oznaceno : Nat := 0
  kategorije : List Kat := []
  bristol : Option Nat := none        -- 1..7
  bol : Option Nat := none            -- 0..10
  sluz : Bool := false
  gubitakTezine : Bool := false
  tri_sedmice : Bool := false
deriving Repr

def Ulaz.odg (u : Ulaz) (k : Pitanje) : Odgovor := (u.odgovori.lookup k).getD .nema

/-! ## Pomoćne funkcije -/

/-- `Math.max(...l, 0)`. -/
def maks : List Nat → Nat
  | [] => 0
  | x :: xs => max x (maks xs)

/-- Nivo za jednu kategoriju boje (`colorLevel`). -/
def nivoBoje (c : Kat) (a : Pitanje → Odgovor) : Option Nat :=
  match c with
  | .crna =>
    if a .c_tar = .da then some 4
    else if a .c_tar ≠ .ne then some 3
    else if a .c_iron = .da ∨ a .c_bism = .da ∨ a .c_darkfood = .da then some 2
    else some 3
  | .tamnocrvena | .crvena => if a .c_redfood = .da then some 2 else some 3
  | .crvenkasta => some 2
  | .blijeda =>
    if a .c_jaund = .da then some 3 else if a .c_barium = .da then some 2 else some 2
  | .zuta => if a .c_fat = .da then some 2 else some 1
  | .zelena => some 1
  | _ => none

/-- Da li se boja uopšte ocjenjuje (grana `else` u koraku 2 funkcije `decide`). -/
def Ulaz.bojaSeOcjenjuje (u : Ulaz) : Bool :=
  let foto := u.izvor == .foto
  let bezPodrucja := foto && u.pokrivenost == .nema && !(u.oznaceno > 0)
  !(u.izvor == .nema) && !bezPodrucja && !(u.kvalitet == .nedovoljan && foto)

def Ulaz.sumnjivaBoja (u : Ulaz) : Bool :=
  u.kategorije.any Kat.sus && !(u.kvalitet == .nedovoljan)

/-- Nivoi iz boje, uključujući pravilo za lijekove protiv zgrušavanja. -/
def nivoiBoje (u : Ulaz) (prije : List Nat) : List Nat :=
  if u.bojaSeOcjenjuje then
    let l := u.kategorije.filterMap (fun c => nivoBoje c u.odg)
    if u.kategorije.any Kat.sus && u.odg .c_thin == .da then
      l ++ [min 3 (maks (prije ++ l) + 1)]
    else l
  else []

def nivoiBristol (u : Ulaz) : List Nat :=
  match u.bristol with
  | none => []
  | some b =>
    let osnova := if b = 3 ∨ b = 4 then 0 else 1
    let l :=
      if b ≥ 6 ∧ u.sumnjivaBoja then 3
      else if b ≥ 6 ∧ (u.odg .s_fever = .da ∨ u.odg .s_dehyd = .da) then 3
      else if b = 1 ∧ (u.bol.getD 0) ≥ 7 then 2
      else osnova
    let l := if b ≥ 6 ∧ (u.odg .s_fever = .nesig ∨ u.odg .s_dehyd = .nesig) then max l 2 else l
    [l]

def listaBol (u : Ulaz) : List Nat :=
  match u.bol with
  | some p => if p ≥ 8 then [3] else if p ≥ 5 then [2] else []
  | none => []

def listaSluz (u : Ulaz) : List Nat :=
  if u.sluz then (if u.sumnjivaBoja then [3] else [1]) else []

def listaTezina (u : Ulaz) : List Nat := if u.gubitakTezine then [2] else []

def listaTriSedmice (u : Ulaz) : List Nat :=
  let promjena := (match u.bristol with | some b => b != 3 && b != 4 | none => false) ||
    u.sumnjivaBoja || u.sluz
  if u.tri_sedmice && promjena then [2] else []

def nivoiProsireni (u : Ulaz) : List Nat :=
  listaBol u ++ listaSluz u ++ listaTezina u ++ listaTriSedmice u

/-! ## Odluka -/

def Ulaz.hitnoDa (u : Ulaz) : Bool := hitna.any (fun k => u.odg k == .da)
def Ulaz.faliHitno (u : Ulaz) : Bool := hitna.any (fun k => u.odg k == .nema)

/-- Svi prikupljeni nivoi (niz `levels` u `decide`). -/
def sviNivoi (u : Ulaz) : List Nat :=
  let nesig := (hitna.filter (fun k => u.odg k == .nesig)).map (fun _ => 3)
  nesig ++ nivoiBoje u nesig ++ nivoiBristol u ++ nivoiProsireni u

/-- Završni korak: maksimum, pa dva bezbjednosna pravila protiv umirujućeg zaključka. -/
def zavrsi (u : Ulaz) (S : List Nat) : Option Nat :=
  if S = [] then none
  -- 2.0.3: uz fotografiju nikad nivo 0.
  else if maks S = 0 ∧ u.izvor = .foto then none
  -- Nema niskog nivoa dok nisu odgovorena sva hitna pitanja.
  else if maks S ≤ 1 ∧ u.faliHitno = true then none
  else some (maks S)

/-- Nivo preporuke (`decide(...).level`): `some 0..4` ili `none` (bez nivoa). -/
def odluci (u : Ulaz) : Option Nat :=
  if u.hitnoDa then some 4 else zavrsi u (sviNivoi u)

/-! ## Leme o maksimumu -/

theorem le_maks {x : Nat} : ∀ {l : List Nat}, x ∈ l → x ≤ maks l
  | _ :: _, .head _ => Nat.le_max_left _ _
  | y :: _, .tail _ h => Nat.le_trans (le_maks h) (Nat.le_max_right y _)

theorem maks_le {n : Nat} : ∀ {l : List Nat}, (∀ x ∈ l, x ≤ n) → maks l ≤ n
  | [], _ => Nat.zero_le _
  | x :: _, h => Nat.max_le.mpr ⟨h x (.head _), maks_le (fun y hy => h y (.tail _ hy))⟩

/-! ## Teoreme o boji -/

/-- B1. Za svaku boju koja može značiti krv, nivo je najmanje 2 (ljekar uskoro),
bez obzira na odgovore. Objašnjenje hranom ili lijekovima nikad ne spušta ispod 2. -/
theorem sus_nivo_bar_2 (c : Kat) (hc : c.sus = true) (a : Pitanje → Odgovor) :
    ∃ n, nivoBoje c a = some n ∧ 2 ≤ n := by
  cases c <;> simp [Kat.sus] at hc <;> simp only [nivoBoje] <;>
    repeat (first | (split <;> try simp) | simp)

/-- B2. Smeđa boja sama nikad ne daje nivo: boja nije razlog za umirujući zaključak. -/
theorem smeda_bez_nivoa (a : Pitanje → Odgovor) : nivoBoje .smeda a = none := rfl

/-- B3. Nivo boje nikad nije veći od 4. -/
theorem nivoBoje_le_4 (c : Kat) (a : Pitanje → Odgovor) (n : Nat)
    (h : nivoBoje c a = some n) : n ≤ 4 := by
  cases c <;> simp only [nivoBoje] at h <;> (repeat' split at h) <;> simp_all <;> omega

/-! ## Leme o završnom koraku -/

theorem zavrsi_some (u : Ulaz) (S : List Nat) (n : Nat) (h : zavrsi u S = some n) :
    n = maks S ∧ ¬ (n = 0 ∧ u.izvor = .foto) ∧ ¬ (n ≤ 1 ∧ u.faliHitno = true) := by
  unfold zavrsi at h
  repeat' split at h
  all_goals simp_all

theorem zavrsi_bar_2 (u : Ulaz) (S : List Nat) (m : Nat) (hm : m ∈ S) (h2 : 2 ≤ m) :
    zavrsi u S = some (maks S) := by
  have hge : 2 ≤ maks S := Nat.le_trans h2 (le_maks hm)
  have hne : S ≠ [] := List.ne_nil_of_mem hm
  unfold zavrsi
  simp only [hne, if_false]
  rw [if_neg (by omega), if_neg (by omega)]

/-! ## Teoreme o odluci -/

/-- T1. Ako je bilo koji hitni simptom „da“, nivo je uvijek 4 (HITNO),
bez obzira na boju, oblik, fotografiju i sve ostalo. -/
theorem hitno_uvijek_4 (u : Ulaz) (k : Pitanje) (hk : k ∈ hitna) (h : u.odg k = .da) :
    odluci u = some 4 := by
  have : u.hitnoDa = true := List.any_eq_true.mpr ⟨k, hk, by simp [h]⟩
  simp [odluci, this]

/-- T2. Uz fotografiju nivo nikad nije 0 (nema „bez prijavljenih znakova upozorenja“). -/
theorem foto_nikad_0 (u : Ulaz) (hf : u.izvor = .foto) : odluci u ≠ some 0 := by
  intro h
  unfold odluci at h
  split at h
  · simp at h
  · have := zavrsi_some u _ 0 h
    exact this.2.1 ⟨rfl, hf⟩

/-- T3. Dok bar jedno hitno pitanje nije odgovoreno, nivo nikad nije 0 ni 1. -/
theorem fali_hitno_nema_niskog (u : Ulaz) (k : Pitanje) (hk : k ∈ hitna) (h : u.odg k = .nema)
    (n : Nat) (hn : odluci u = some n) : 2 ≤ n := by
  have hf : u.faliHitno = true := List.any_eq_true.mpr ⟨k, hk, by simp [h]⟩
  unfold odluci at hn
  split at hn
  · simp at hn; omega
  · have := (zavrsi_some u _ n hn).2.2
    exact Nat.le_of_not_lt (fun hc => this ⟨by omega, hf⟩)

/-- Svi nivoi iz boje su najviše 4. -/
theorem nivoiBoje_le_4 (u : Ulaz) (p : List Nat) : ∀ x ∈ nivoiBoje u p, x ≤ 4 := by
  intro x hx
  unfold nivoiBoje at hx
  split at hx
  · simp only [] at hx
    split at hx
    · rcases List.mem_append.mp hx with h | h
      · obtain ⟨c, _, hc⟩ := List.mem_filterMap.mp h; exact nivoBoje_le_4 c _ x hc
      · simp at h; omega
    · obtain ⟨c, _, hc⟩ := List.mem_filterMap.mp hx; exact nivoBoje_le_4 c _ x hc
  · simp at hx

theorem nivoiBristol_le_4 (u : Ulaz) : ∀ x ∈ nivoiBristol u, x ≤ 4 := by
  intro x hx
  unfold nivoiBristol at hx
  split at hx
  · simp at hx
  · simp only [List.mem_singleton] at hx
    subst hx
    repeat' split
    all_goals omega

theorem listaBol_le (u : Ulaz) : ∀ x ∈ listaBol u, x ≤ 3 := by
  intro x hx; unfold listaBol at hx
  split at hx
  · split at hx
    · simp at hx; omega
    · split at hx <;> simp at hx; omega
  · simp at hx

theorem listaSluz_le (u : Ulaz) : ∀ x ∈ listaSluz u, x ≤ 3 := by
  intro x hx; unfold listaSluz at hx
  split at hx
  · split at hx <;> simp at hx <;> omega
  · simp at hx

theorem listaTezina_le (u : Ulaz) : ∀ x ∈ listaTezina u, x ≤ 3 := by
  intro x hx; unfold listaTezina at hx; split at hx <;> simp at hx; omega

theorem listaTriSedmice_le (u : Ulaz) : ∀ x ∈ listaTriSedmice u, x ≤ 3 := by
  intro x hx; unfold listaTriSedmice at hx; split at hx <;> simp at hx <;> omega

theorem nivoiProsireni_le_4 (u : Ulaz) : ∀ x ∈ nivoiProsireni u, x ≤ 4 := by
  intro x hx
  unfold nivoiProsireni at hx
  simp only [List.mem_append] at hx
  rcases hx with ((h | h) | h) | h
  · have := listaBol_le u x h; omega
  · have := listaSluz_le u x h; omega
  · have := listaTezina_le u x h; omega
  · have := listaTriSedmice_le u x h; omega

/-- T4. Nivo je uvijek u opsegu 0–4. -/
theorem nivo_le_4 (u : Ulaz) (n : Nat) (hn : odluci u = some n) : n ≤ 4 := by
  unfold odluci at hn
  split at hn
  · simp at hn; omega
  · rw [(zavrsi_some u _ n hn).1]
    apply maks_le
    intro x hx
    simp only [sviNivoi, List.mem_append] at hx
    rcases hx with ((hx | hx) | hx) | hx
    · simp at hx; omega
    · exact nivoiBoje_le_4 u _ x hx
    · exact nivoiBristol_le_4 u x hx
    · exact nivoiProsireni_le_4 u x hx

/-- Nivo boje c ulazi u niz nivoa kad se boja ocjenjuje. -/
theorem nivoBoje_u_nizu (u : Ulaz) (hb : u.bojaSeOcjenjuje = true)
    (c : Kat) (hc : c ∈ u.kategorije) (m : Nat) (hm : nivoBoje c u.odg = some m) :
    m ∈ sviNivoi u := by
  simp only [sviNivoi, List.mem_append]
  refine Or.inl (Or.inl (Or.inr ?_))
  unfold nivoiBoje
  simp only [hb, if_true]
  split
  · exact List.mem_append_left _ (List.mem_filterMap.mpr ⟨c, hc, hm⟩)
  · exact List.mem_filterMap.mpr ⟨c, hc, hm⟩

/-- T5. Sumnjiva boja (moguća krv) koja se ocjenjuje uvijek daje nivo najmanje 2,
pa nikad „bez nivoa“ ni umirujući ishod. -/
theorem sumnjiva_boja_bar_2 (u : Ulaz) (hb : u.bojaSeOcjenjuje = true)
    (c : Kat) (hc : c ∈ u.kategorije) (hs : c.sus = true) :
    ∃ n, odluci u = some n ∧ 2 ≤ n := by
  unfold odluci
  split
  · exact ⟨4, rfl, by omega⟩
  · obtain ⟨m, hm, h2⟩ := sus_nivo_bar_2 c hs u.odg
    have hin := nivoBoje_u_nizu u hb c hc m hm
    exact ⟨_, zavrsi_bar_2 u _ m hin h2, Nat.le_trans h2 (le_maks hin)⟩

/-- T6. Crna boja uz „katranastu“ stolicu (c_tar = da) kada se boja ocjenjuje uvijek daje HITNO. -/
theorem crna_katran_hitno (u : Ulaz) (hb : u.bojaSeOcjenjuje = true)
    (hc : Kat.crna ∈ u.kategorije) (ht : u.odg .c_tar = .da) : odluci u = some 4 := by
  have h4 : nivoBoje .crna u.odg = some 4 := by simp [nivoBoje, ht]
  have hin := nivoBoje_u_nizu u hb .crna hc 4 h4
  have hz : odluci u = some (maks (sviNivoi u)) ∨ odluci u = some 4 := by
    unfold odluci; split
    · exact Or.inr rfl
    · exact Or.inl (zavrsi_bar_2 u _ 4 hin (by omega))
  rcases hz with hz | hz
  · have hle := nivo_le_4 u _ hz
    have hge := le_maks hin
    rw [hz]; congr 1; omega
  · exact hz

end Pravila
