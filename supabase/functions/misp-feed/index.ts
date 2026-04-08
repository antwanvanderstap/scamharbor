import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SEVERITY_TO_THREAT_LEVEL: Record<string, string> = {
  high: '1', medium: '2', low: '3'
}

Deno.serve(async (_req: Request) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  const { data: reports, error } = await supabase
    .from('reports')
    .select(`
      id, title, message_text, platform, severity, submitted_at,
      categories ( name ),
      signals ( label ),
      attributes ( type, value, context )
    `)
    .eq('confidence', 'moderator_confirmed')
    .eq('share_misp', true)
    .order('submitted_at', { ascending: false })

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }

  const events = (reports ?? []).map((report: any) => {
    const mispAttributes: any[] = []

    if (report.message_text) {
      mispAttributes.push({
        uuid:     crypto.randomUUID(),
        type:     'text',
        category: 'External analysis',
        value:    report.message_text,
        to_ids:   false,
        comment:  'Original message text'
      })
    }

    if (report.platform) {
      mispAttributes.push({
        uuid:     crypto.randomUUID(),
        type:     'text',
        category: 'Social Network',
        value:    report.platform,
        to_ids:   false,
        comment:  'Platform where the scam was reported'
      })
    }

    for (const attr of report.attributes ?? []) {
      mispAttributes.push({
        uuid:     crypto.randomUUID(),
        type:     mispType(attr.type),
        category: mispCategory(attr.type),
        value:    attr.value,
        to_ids:   attr.type === 'url' || attr.type === 'domain',
        comment:  attr.context ?? ''
      })
    }

    const tags = [
      { name: 'tlp:white' },
      ...(report.signals ?? []).map(({ label }: any) => ({
        name: `social-engineering:${label.toLowerCase().replace(/\s+/g, '-')}`
      }))
    ]

    if (report.categories?.name) {
      tags.push({ name: `scamharbor:category="${report.categories.name}"` })
    }

    return {
      Event: {
        uuid:            crypto.randomUUID(),
        info:            report.title,
        date:            new Date(report.submitted_at).toISOString().slice(0, 10),
        threat_level_id: SEVERITY_TO_THREAT_LEVEL[report.severity] ?? '2',
        distribution:   '3',
        analysis:       '2',
        Attribute:      mispAttributes,
        Tag:            tags
      }
    }
  })

  return new Response(JSON.stringify(events), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300'
    }
  })
})

function mispType(type: string): string {
  const map: Record<string, string> = {
    url:      'url',
    username: 'github-username',
    phone:    'phone-number',
    email:    'email-src',
    phrase:   'text',
    domain:   'domain',
    hashtag:  'text'
  }
  return map[type] ?? 'text'
}

function mispCategory(type: string): string {
  const map: Record<string, string> = {
    url:      'External analysis',
    username: 'Social Network',
    phone:    'Person',
    email:    'Person',
    phrase:   'External analysis',
    domain:   'Network activity',
    hashtag:  'Social Network'
  }
  return map[type] ?? 'External analysis'
}
