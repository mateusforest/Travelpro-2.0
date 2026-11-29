import {fail} from './validation.mjs';

const origin = 'https://api.duffel.com/air/';
const airport = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
const decimal = value => typeof value === 'string' && /^\d{1,12}(?:\.\d{1,4})?$/.test(value);
const money = value => decimal(value) && Number(value) > 0;
const code = (value, prefix) => typeof value === 'string' && value.startsWith(prefix + '_') && /^[A-Za-z0-9_]{5,100}$/.test(value);
const text = (value, max = 160) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
const day = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value + 'T');
const time = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) && Number.isFinite(Date.parse(value));
const externalError = () => fail(502, 'A Duffel não retornou os dados esperados para esta operação.');

export function airCapabilities(env, agency, manager) {
  const token = env.DUFFEL_ACCESS_TOKEN || '';
  const mode = /^duffel_(live|test)_\S+$/.exec(token)?.[1] || 'unavailable';
  const liveAgencies = String(env.DUFFEL_LIVE_AGENCY_IDS || '').split(',').map(value => value.trim());
  const canSearch = mode === 'test' || (mode === 'live' && liveAgencies.includes(agency));
  return {mode, canSearch, canIssue:canSearch && manager};
}

async function call(token, path, {body, orderId, fetcher}) {
  const headers = {Authorization:'Bearer ' + token, 'Duffel-Version':'v2', Accept:'application/json'};
  if (body) headers['Content-Type'] = 'application/json';
  if (orderId) headers['x-client-correlation-id'] = orderId;
  let response;
  try {
    response = await fetcher(origin + path, {
      method:body ? 'POST' : 'GET', headers, body:body ? JSON.stringify({data:body}) : undefined,
      redirect:'error', signal:AbortSignal.timeout(orderId ? 135000 : 30000)
    });
    const result = await response.json();
    if (response.ok && response.status !== 202 && result && Object.hasOwn(result, 'data')) return result.data;
    const reason = Array.isArray(result?.errors) ? result.errors[0]?.code : '';
    const definitive = response.status === 422 && (result.errors?.[0]?.type === 'validation_error' || [
      'offer_expired','insufficient_balance','order_not_created','payment_amount_does_not_match_order_amount',
      'payment_currency_does_not_match_order_currency','order_passengers_incompatible_with_offer',
      'duplicate_passenger_names','price_changed','offer_no_longer_available','payment_declined','invalid_phone_number','invalid_email_address'
    ].includes(reason));
    const guidance = {
      insufficient_balance:'Saldo da plataforma insuficiente para esta emissão.',
      offer_expired:'A oferta venceu. Faça uma nova busca.',
      offer_no_longer_available:'A oferta perdeu a disponibilidade. Faça uma nova busca.',
      price_changed:'O preço mudou. Atualize a tarifa antes de continuar.',
      duplicate_passenger_names:'A companhia precisa distinguir passageiros com o mesmo nome. Confira os nomes completos.'
    };
    const error = new Error(guidance[reason] || (definitive ? 'A companhia recusou a emissão. Confira a oferta e os dados dos passageiros.' : 'Não foi possível obter a confirmação da Duffel.'));
    error.status = response.status === 429 ? 429 : definitive ? 409 : 502;
    error.definitive = definitive;
    throw error;
  } catch (error) {
    if (error.status) throw error;
    fail(502, 'A Duffel não respondeu com uma confirmação. Consulte a situação no atendimento.');
  }
}

function fareRule(rule) {
  const knownPenalty = decimal(rule?.penalty_amount) && airport(rule.penalty_currency);
  return {allowed:typeof rule?.allowed === 'boolean' ? rule.allowed : null,
    amount:knownPenalty ? rule.penalty_amount : null, currency:knownPenalty ? rule.penalty_currency : null};
}

function fareConditions(rules) {
  return {change:fareRule(rules?.change_before_departure),refund:fareRule(rules?.refund_before_departure)};
}

function carriageUrl(carrier) {
  try {
    const url = new URL(carrier?.conditions_of_carriage_url);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function baggage(segment, ids) {
  const rows = [];
  for (const pax of segment.passengers || []) {
    let index = ids.indexOf(pax.passenger_id);
    if (index === -1 && ids.length === 1 && segment.passengers.length === 1) index = 0;
    if (index < 0) continue;
    for (const bag of pax.baggages || []) {
      if (['checked','carry_on'].includes(bag?.type) && Number.isInteger(bag.quantity) && bag.quantity >= 0) {
        rows.push({passenger:index + 1,type:bag.type,quantity:bag.quantity});
      }
    }
  }
  return rows;
}

function eligibleOffer(raw) {
  if (!raw || raw.partial) return false;
  if (raw.passenger_identity_documents_required && !raw.supported_passenger_identity_document_types?.includes('passport')) return false;
  // Previously priced offers can bind the order to a particular payment method or ancillary.
  if (raw.intended_payment_methods?.some(method => method.type !== 'balance')) return false;
  return !raw.intended_services?.length;
}

function itinerary(slices, ids) {
  if (!Array.isArray(slices) || !slices.length || slices.length > 2) externalError();
  return slices.map(slice => {
    if (!Array.isArray(slice?.segments) || !slice.segments.length) externalError();
    const segments = slice.segments.map(segment => {
      const org = segment?.origin?.iata_code, dst = segment?.destination?.iata_code;
      const carrier = text(segment?.operating_carrier?.name);
      if (!airport(org) || !airport(dst) || !carrier || !time(segment.departing_at) || !time(segment.arriving_at)) externalError();
      return {origin:org, destination:dst, departingAt:segment.departing_at, arrivingAt:segment.arriving_at,
        carrier, flightNumber:text((segment.marketing_carrier?.iata_code || '') + (segment.marketing_carrier_flight_number || '')),
        baggage:baggage(segment,ids), termsUrl:carriageUrl(segment.operating_carrier)};
    });
    return {origin:segments[0].origin, destination:segments.at(-1).destination, change:fareRule(slice.conditions?.change_before_departure), segments};
  });
}

function normalizeOffer(raw, mode, count) {
  if (!code(raw?.id, 'off') || raw.live_mode !== (mode === 'live') || !time(raw.expires_at) || !money(raw.total_amount) || !airport(raw.total_currency)) externalError();
  const ids = raw.passengers?.map(p => p?.id);
  if (!Array.isArray(ids) || ids.length !== count || !ids.every(id => code(id, 'pas')) || new Set(ids).size !== count) externalError();
  if (!eligibleOffer(raw)) {
    fail(422, 'Esta oferta exige outro meio de pagamento, serviço ou documento. Faça uma nova busca.');
  }
  return {
    providerId:raw.id, passengerIds:ids,
    fare:{amount:raw.total_amount, currency:raw.total_currency, expiresAt:raw.expires_at,
      passengerCount:count, requiresPassport:raw.passenger_identity_documents_required === true, conditions:fareConditions(raw.conditions), slices:itinerary(raw.slices,ids)}
  };
}

export function duffelClient(token, mode, fetcher = fetch) {
  const request = (path, body, orderId) => call(token, path, {body, orderId, fetcher});
  return {
    async search(input, now) {
      const {origin:from, destination:to, start, end, travelers} = input;
      // Accept today's departures in time zones west of UTC as well.
      const earliest = new Date(now - 12 * 3600000).toISOString().slice(0,10);
      if (!airport(from) || !airport(to) || from === to || !day(start) || start < earliest || (end && (!day(end) || end < start)) || !Number.isInteger(travelers) || travelers < 1 || travelers > 9) {
        fail(422, 'Confira os aeroportos, as datas e a quantidade de passageiros adultos (1 a 9).');
      }
      const slices = [{origin:from, destination:to, departure_date:start}];
      if (end) slices.push({origin:to, destination:from, departure_date:end});
      const search = await request('offer_requests?return_offers=false&supplier_timeout=18000', {
        slices, cabin_class:'economy', passengers:Array.from({length:travelers}, () => ({type:'adult'}))
      });
      if (!code(search?.id, 'orq') || search.live_mode !== (mode === 'live')) externalError();
      const offers = await request('offers?offer_request_id=' + encodeURIComponent(search.id) + '&sort=total_amount&limit=12');
      if (!Array.isArray(offers)) externalError();
      return offers.slice(0,12)
        .filter(offer => eligibleOffer(offer) && Date.parse(offer.expires_at) > now)
        .map(offer => normalizeOffer(offer, mode, travelers));
    },
    async refresh(offer) {
      const updated = normalizeOffer(await request('offers/' + encodeURIComponent(offer.providerId)), mode, offer.fare.passengerCount);
      if (updated.providerId !== offer.providerId) externalError();
      return updated;
    },
    async order(id, offer, passengers) {
      return request('orders', {type:'instant', selected_offers:[offer.providerId],
        payments:[{type:'balance',amount:offer.fare.amount,currency:offer.fare.currency}],
        metadata:{travelpro_order:id}, passengers}, id);
    },
    async locate(row, offer) {
      const results = await request('orders?offer_id=' + encodeURIComponent(offer.providerId) + '&limit=10');
      if (!Array.isArray(results)) externalError();
      return results.find(order => order?.metadata?.travelpro_order === row.id && order.offer_id === offer.providerId);
    }
  };
}

export function passengerDetails(values, offer) {
  if (!Array.isArray(values) || values.length !== offer.passengerIds.length) fail(422, 'Informe os dados de cada passageiro da tarifa.');
  const outbound = offer.fare.slices[0].segments[0].departingAt.slice(0,10);
  const lastDate = offer.fare.slices.at(-1).segments.at(-1).arrivingAt.slice(0,10);
  return values.map((value, i) => {
    const p = value || {}, given = text(p.givenName, 100), family = text(p.familyName, 100);
    const email = text(p.email, 254), phone = text(p.phone, 20);
    const age = Number(outbound.slice(0,4)) - Number(String(p.bornOn).slice(0,4)) - (outbound.slice(5) < String(p.bornOn).slice(5) ? 1 : 0);
    if (!given || !family || !['m','f'].includes(p.gender) || !['mr','mrs','ms','miss'].includes(p.title) || !day(p.bornOn) || age < 18 || age > 125 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\+[1-9]\d{6,14}$/.test(phone)) {
      fail(422, 'Confira nome, nascimento, tratamento, sexo, e-mail e telefone com código de país do passageiro ' + (i + 1) + '.');
    }
    const pax = {id:offer.passengerIds[i], given_name:given, family_name:family, born_on:p.bornOn, title:p.title, gender:p.gender, email, phone_number:phone};
    if (p.passport || offer.fare.requiresPassport) {
      const doc = p.passport || {};
      if (!/^[A-Z0-9]{3,25}$/i.test(text(doc.number,25)) || !/^[A-Z]{2}$/.test(text(doc.country,2)) || !day(doc.expiresOn) || doc.expiresOn < lastDate) {
        fail(422, 'Confira passaporte, país emissor e validade do passageiro ' + (i + 1) + '.');
      }
      pax.identity_documents = [{type:'passport',unique_identifier:doc.number,issuing_country_code:doc.country,expires_on:doc.expiresOn}];
    }
    return pax;
  });
}

export function orderReceipt(raw, row, offer) {
  if (!code(raw?.id, 'ord') || raw.live_mode !== (row.mode === 'live') || raw.offer_id !== offer.providerId || raw.metadata?.travelpro_order !== row.id || raw.cancelled_at) externalError();
  const ids = raw.passengers?.map(p => p?.id);
  if (!Array.isArray(ids) || ids.length !== offer.fare.passengerCount || !ids.every(id => code(id, 'pas')) || new Set(ids).size !== ids.length) externalError();
  const docs = (raw.documents || []).filter(doc => doc?.type === 'electronic_ticket' && text(doc.unique_identifier,100) && doc.passenger_ids?.some(id=>ids.includes(id)));
  const passengers = raw.passengers.map(pax => ({
    name:[text(pax.given_name),text(pax.family_name)].filter(Boolean).join(' '),
    tickets:docs.filter(doc => doc.passenger_ids.includes(pax.id)).map(doc => doc.unique_identifier)
  }));
  // A ticketless airline may only supply a locator. That is a booked order and can
  // have a booking receipt; an electronic ticket requires a document for every passenger.
  const allTicketed = passengers.every(pax => pax.tickets.length);
  if (!money(raw.total_amount) || !airport(raw.total_currency)) externalError();
  return {
    status:allTicketed ? 'issued' : 'booked',
    result:{providerOrderId:raw.id,reference:text(raw.booking_reference,100),tickets:docs.map(doc => doc.unique_identifier),passengers,
      conditions:fareConditions(raw.conditions),slices:itinerary(raw.slices,ids),amount:raw.total_amount,currency:raw.total_currency}
  };
}
