-- Trabajador de Path of Building PoE2 sin interfaz (fase 2, «¿Me mejora?").
-- Lo ejecuta on-my-path.exe --pob-trabajador con la lua51.dll de la instalación de PoB2 del usuario
-- y el directorio de trabajo en esa instalación. Antes se ha ejecutado simplegraphic.lua (stubs de PoB).
-- Basado en HeadlessWrapper.lua de PoB2 (MIT, ver LICENCIA-POB.md).
--
-- Protocolo: una petición JSON por línea en stdin; cada respuesta es una línea en stdout que empieza
-- por "@@OMP " seguida de JSON. Todo lo que imprime PoB va a stderr para no mezclarse.
-- Nunca se llama a main:Shutdown(): así PoB no reescribe el Settings.xml del usuario.

local salida = io.stdout
print = function(...)
  local partes = {}
  for i = 1, select("#", ...) do partes[#partes + 1] = tostring((select(i, ...))) end
  io.stderr:write(table.concat(partes, "\t"), "\n")
end

package.path = "lua/?.lua;lua/?/init.lua;" .. package.path
package.cpath = "./?.dll;" .. package.cpath

function GetVirtualScreenSize() return 1920, 1080 end

__callbackTable__ = {}
function runCallback(name, ...)
  if __callbackTable__[name] then
    return __callbackTable__[name](...)
  elseif __mainObject__ and __mainObject__[name] then
    return __mainObject__[name](__mainObject__, ...)
  end
end

local requireOriginal = require
function require(name)
  -- Sin red: PoB no necesita lcurl para calcular.
  if name == "lcurl.safe" then return end
  return requireOriginal(name)
end

arg = {}
dofile("Launch.lua")
__mainObject__.continuousIntegrationMode = nil
runCallback("OnInit")
runCallback("OnFrame")

local json = require("dkjson")

local function responder(t)
  salida:write("@@OMP ", json.encode(t), "\n")
  salida:flush()
end

if __mainObject__.promptMsg then
  responder({ error = "PoB2 no arrancó: " .. tostring(__mainObject__.promptMsg) })
  return
end

local build
local buildCargada -- { ruta, mtime } de la build cargada, para no recargarla en cada item

local function leerArchivo(ruta)
  local f, err = io.open(ruta, "rb")
  if not f then error("no se puede abrir la build: " .. tostring(err)) end
  local datos = f:read("*a")
  f:close()
  return datos
end

local function cargar(ruta, mtime)
  if buildCargada and buildCargada.ruta == ruta and buildCargada.mtime == mtime then return end
  if GlobalCache and GlobalCache.cachedData and wipeGlobalCache then wipeGlobalCache() end
  local nombre = ruta:match("([^/\\]+)%.xml$") or "build"
  __mainObject__.main:SetMode("BUILD", false, nombre, leerArchivo(ruta))
  runCallback("OnFrame")
  build = __mainObject__.main.modes["BUILD"]
  if not (build and build.calcsTab) then error("PoB2 no pudo cargar la build") end
  buildCargada = { ruta = ruta, mtime = mtime }
end

local STATS = {
  "FullDPS", "CombinedDPS", "TotalDPS", "Life", "EnergyShield", "Mana", "Spirit", "Armour", "Evasion",
  "FireResist", "ColdResist", "LightningResist", "ChaosResist", "TotalEHP", "EffectiveMovementSpeedMod",
  "Str", "Dex", "Int",
}

local function copiarStats(salidaCalc)
  local t = {}
  for _, k in ipairs(STATS) do
    if type(salidaCalc[k]) == "number" then t[k] = salidaCalc[k] end
  end
  return t
end

local function infoBuild()
  local spec = build.spec
  return {
    nombre = build.buildName,
    nivel = build.characterLevel,
    clase = spec and spec.curClassName,
    ascendencia = spec and spec.curAscendClassName,
  }
end

local function huecosValidos(item)
  local itemsTab = build.itemsTab
  local huecos = {}
  for _, slot in ipairs(itemsTab.orderedSlots) do
    local nombre = slot.slotName
    -- Solo los huecos principales: sin los de cambio de arma («Swap», «Weapon 1 Set 3»), joyas del árbol ni huecos hijos.
    if not slot.nodeId and not slot.parentSlot and not nombre:find("Swap") and not nombre:find(" Set ")
      and itemsTab:IsItemValidForSlot(item, nombre) then
      huecos[#huecos + 1] = nombre
    end
  end
  return huecos
end

-- Texto de los mods del item equipado (implícitos, runas, explícitos) para compararlos con el analizado.
local function lineasItem(item)
  local lineas = {}
  if not item then return lineas end
  for _, campo in ipairs({ "enchantModLines", "runeModLines", "implicitModLines", "explicitModLines" }) do
    for _, m in ipairs(item[campo] or {}) do
      if type(m) == "table" and type(m.line) == "string" then lineas[#lineas + 1] = m.line end
    end
  end
  return lineas
end

local function delta(peticion)
  local item = new("Item"):Item((peticion.texto:gsub("\r\n", "\n")))
  if not (item and item.base) then error("PoB2 no reconoce el item") end
  if item.NormaliseQuality then item:NormaliseQuality() end
  local calc, base = build.calcsTab:GetMiscCalculator()
  local itemsTab = build.itemsTab
  local huecos = {}
  for _, nombre in ipairs(peticion.huecos or huecosValidos(item)) do
    local actual = itemsTab.items[itemsTab.slots[nombre] and itemsTab.slots[nombre].selItemId or 0]
    local despues = calc({ repSlotName = nombre, repItem = item })
    huecos[#huecos + 1] = {
      hueco = nombre,
      actual = actual and actual.name or nil,
      mods = actual and lineasItem(actual) or nil,
      despues = copiarStats(despues),
    }
  end
  -- Huecos vacíos en la build (p. ej. un tercer anillo sin desbloquear) solo si no hay otro ocupado.
  local ocupados = {}
  for _, h in ipairs(huecos) do if h.actual then ocupados[#ocupados + 1] = h end end
  if #ocupados > 0 then huecos = ocupados end
  return { item = item.name, base = copiarStats(base), huecos = huecos, build = infoBuild() }
end

-- Fase 3 (crafteo): mods que pueden salir en la base del item, con su nivel, peso y texto con rangos.
local function lineasMod(mod)
  local t = {}
  for i = 1, #mod do t[#t + 1] = mod[i] end
  return t
end

local function datosMod(id, mod, peso)
  return {
    id = id, tipo = mod.type, grupo = mod.group, afijo = mod.affix, nivel = mod.level or 1,
    peso = peso, lineas = lineasMod(mod), tags = mod.modTags or {},
  }
end

local function modsPosibles(peticion)
  local item = new("Item"):Item((peticion.texto:gsub("\r\n", "\n")))
  if not (item and item.base) then error("PoB2 no reconoce el item") end
  local pool = {}
  for id, mod in pairs(item.affixes or {}) do
    if mod.type == "Prefix" or mod.type == "Suffix" then
      local peso = item:GetModSpawnWeight(mod)
      if peso > 0 then pool[#pool + 1] = datosMod(id, mod, peso) end
    end
  end
  local base = item.base
  local claves = { item.type, base.subType, base.subType and (base.subType .. item.type) }
  local esencias = {}
  for _, e in pairs(data.essences or {}) do
    local modId
    for _, k in ipairs(claves) do
      if k and e.mods[k] then modId = e.mods[k]; break end
    end
    local mod = modId and ((item.affixes or {})[modId] or data.itemMods.Item[modId] or data.itemMods.Exclusive[modId])
    if mod then
      esencias[#esencias + 1] = { nombre = e.name, nivel = e.tierLevel, mod = datosMod(modId, mod, 0) }
    end
  end
  local tags = {}
  for k in pairs(base.tags or {}) do tags[#tags + 1] = k end
  return {
    base = item.baseName, tipo = item.type, subtipo = base.subType, rareza = item.rarity,
    nivelItem = item.itemLevel, tags = tags, pool = pool, esencias = esencias,
  }
end

-- Bases del juego: lo usa herramientas/generar-bases.py para generar los datos incluidos en la app.
local function listarBases()
  local bases = {}
  for nombre, base in pairs(data.itemBases) do
    if not base.hidden then
      bases[#bases + 1] = { nombre = base.name or nombre, tipo = base.type, subtipo = base.subType, nivel = base.req and base.req.level or 0 }
    end
  end
  return { bases = bases }
end

for linea in io.lines() do
  local peticion = json.decode(linea)
  local ok, resultado = pcall(function()
    if type(peticion) ~= "table" then error("petición no válida") end
    if peticion.cmd == "mods" then return modsPosibles(peticion) end
    if peticion.cmd == "bases" then return listarBases() end
    cargar(peticion.build, peticion.mtime)
    if peticion.cmd == "build" then return { build = infoBuild() } end
    if peticion.cmd == "delta" then return delta(peticion) end
    error("orden desconocida: " .. tostring(peticion.cmd))
  end)
  if ok then responder(resultado) else responder({ error = tostring(resultado) }) end
end
