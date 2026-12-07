import { NextResponse } from "next/server";
import crypto from "crypto";
import { ensureDb, getPool } from "../../../lib/db";
import { getSessionUser } from "../../../lib/auth";

function mapPetRow(r) {
  return {
    id: r.id,
    name: r.name,
    species: r.species,
    breed: r.breed || "",
    weightKg: Number(r.weight_kg || 0),
    birthday: r.birthday || "",
    vaccineNote: r.vaccine_note || "",
    notes: r.notes || "",
    createdAt: r.created_at,
  };
}

export async function GET() {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ pets: [] });
  }
  const pool = getPool();
  const { rows } = await pool.query(
    "SELECT * FROM pet_profiles WHERE user_id = $1 ORDER BY created_at DESC",
    [user.id]
  );
  return NextResponse.json({ pets: rows.map(mapPetRow) });
}

export async function POST(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim().slice(0, 60);
  if (!name) {
    return NextResponse.json({ error: "Vui lòng nhập tên bé cưng." }, { status: 400 });
  }
  const species = ["DOG", "CAT", "SMALL_PET"].includes(body.species) ? body.species : "DOG";
  const breed = String(body.breed || "").trim().slice(0, 80);
  const weightKg = Math.max(0.1, Math.min(120, Number(body.weightKg) || 3));
  const birthday = String(body.birthday || "").trim().slice(0, 20);
  const vaccineNote = String(body.vaccineNote || "").trim().slice(0, 200);
  const notes = String(body.notes || "").trim().slice(0, 300);

  const pool = getPool();
  const id = "pet_" + crypto.randomBytes(5).toString("hex");
  const { rows } = await pool.query(
    `INSERT INTO pet_profiles (id, user_id, name, species, breed, weight_kg, birthday, vaccine_note, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [id, user.id, name, species, breed, weightKg, birthday, vaccineNote, notes]
  );

  return NextResponse.json({ pet: mapPetRow(rows[0]) }, { status: 201 });
}

export async function DELETE(req) {
  await ensureDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Thiếu id hồ sơ thú cưng." }, { status: 400 });
  }

  const pool = getPool();
  await pool.query("DELETE FROM pet_profiles WHERE id = $1 AND user_id = $2", [id, user.id]);
  return NextResponse.json({ success: true });
}
