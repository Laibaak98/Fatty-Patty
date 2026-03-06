import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import {
  categories as hardcodedCategories,
  menuItems as hardcodedMenuItems,
  deals as hardcodedDeals,
} from '@/lib/menu-data'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

function isSupabaseConfigured(): boolean {
  return !!(
    supabaseUrl &&
    supabaseServiceKey &&
    supabaseUrl.startsWith('http') &&
    supabaseServiceKey.length > 20
  )
}

function getSupabase() {
  return createClient(supabaseUrl!, supabaseServiceKey!)
}

function getFallbackData() {
  const categories = hardcodedCategories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    image: cat.image,
    sort_order: 0,
    is_active: true,
  }))
  const items = hardcodedMenuItems.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    image: item.image,
    image_url: item.image,
    is_available: true,
    category_id: item.category,
    category: { id: item.category, name: hardcodedCategories.find(c => c.id === item.category)?.name || item.category },
    sort_order: 0,
    rating: item.rating,
    is_popular: item.popular || false,
  }))
  const deals = hardcodedDeals.map((deal) => ({
    id: deal.id,
    name: deal.name,
    title: deal.title,
    items: deal.items,
    price: deal.price,
    image: deal.image,
    image_url: deal.image,
    is_active: true,
  }))
  return { categories, items, deals, addOns: [], drinkOptions: [] }
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    console.warn('[menu API] Supabase not configured, using fallback')
    return NextResponse.json({ data: getFallbackData(), error: null })
  }

  try {
    const supabase = getSupabase()

    // Fetch all menu data in parallel — using V1 schema columns
    const [categoriesResult, itemsResult, dealsResult, addOnsResult, drinkOptionsResult] =
      await Promise.all([
        supabase
          .from('categories')
          .select('*')
          .eq('is_active', true)
          .order('sort_order'),
        supabase
          .from('menu_items')
          .select('*, category:categories(id, name)')
          .eq('is_available', true)
          .order('sort_order'),
        supabase
          .from('deals')
          .select('*')
          .eq('is_active', true)
          .order('sort_order'),
        supabase
          .from('add_ons')
          .select('*')
          .eq('is_active', true),
        supabase
          .from('drink_options')
          .select('*')
          .eq('is_active', true),
      ])

    if (categoriesResult.error) throw categoriesResult.error
    if (itemsResult.error) throw itemsResult.error
    if (dealsResult.error) throw dealsResult.error
    // add_ons and drink_options may not have data — don't throw on error
    const addOns = addOnsResult.data || []
    const drinkOptions = drinkOptionsResult.data || []

    // Transform V1 DB rows: add image_url alias for frontend compatibility
    const items = (itemsResult.data || []).map((item: Record<string, unknown>) => ({
      ...item,
      image_url: item.image || null,
    }))

    const deals = (dealsResult.data || []).map((deal: Record<string, unknown>) => ({
      ...deal,
      image_url: deal.image || null,
    }))

    return NextResponse.json({
      data: {
        categories: categoriesResult.data,
        items,
        deals,
        addOns,
        drinkOptions,
      },
      error: null,
    })
  } catch (error) {
    console.error('Error fetching menu:', error)
    // Fallback to hardcoded data
    return NextResponse.json({ data: getFallbackData(), error: null })
  }
}
