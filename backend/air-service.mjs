import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {fail} from './validation.mjs';
import {airCapabilities, duffelClient, orderReceipt, passengerDetails} from './duffel.mjs';

function publicOrder(row) {
  if (!row) return null;
  return {id:row.id, offerId:row.offerId, mode:row.mode, status:row.status, reference:'', providerOrderId:'', tickets:[], ...row.result};
}

function validFare(offer, now) {
  if (!(Date.parse(offer.fare.expiresAt) > now)) fail(409, 'A oferta venceu. Faça uma nova busca de voos.');
}

async function reconcile(row, repo, client, now) {
  if (!row || !['booked','unknown','pending'].includes(row.status)) return row;
  if (row.status === 'pending' && now - Date.parse(row.createdAt) < 140000) return row;
  const saved = await repo.getOffer(row.agency, row.offerId);
  if (!saved) return row;
  let receipt;
  try {
    const remote = await client.locate(row, saved.payload);
    if (remote) receipt = orderReceipt(remote, row, saved.payload);
  } catch {
    // A failed lookup never authorizes a second booking.
  }
  if (receipt) return repo.finishOrder(row.agency, row.id, receipt.status, receipt.result);
  if (row.status === 'pending') return repo.finishOrder(row.agency, row.id, 'unknown', {});
  return row;
}

export async function handleAir({action, method, input = {}, agency, actor, manager, env, repo, getWorkspace, fetcher, clock = Date.now}) {
  const statusRequest = action === 'status' && method === 'GET';
  if (!statusRequest && (method !== 'POST' || !['search','reprice','orders'].includes(action))) fail(404, 'Operação aérea não encontrada.');
  const access = airCapabilities(env, agency, manager);
  const tripId = input.trip;
  if (statusRequest && !tripId) return {...access, order:null};
  if (typeof tripId !== 'string' || !tripId || tripId.length > 150) fail(422, 'Escolha um atendimento da agência.');
  const {state} = await getWorkspace();
  const trip = state.trips.find(item => item.id === tripId);
  if (!trip) fail(404, 'Atendimento não encontrado nesta agência.');
  const now = clock();
  const client = duffelClient(env.DUFFEL_ACCESS_TOKEN, access.mode, fetcher);
  if (statusRequest) {
    const activeMode = access.mode === 'unavailable' ? undefined : access.mode;
    let row = await repo.getOrder(agency, tripId, activeMode);
    if (!row && activeMode) row = await repo.getOrder(agency, tripId);
    if (access.canSearch && row?.mode === access.mode) row = await reconcile(row,repo,client,now);
    return {...access,order:publicOrder(row)};
  }
  if (!access.canSearch) fail(503, 'A busca aérea ainda não foi ativada para esta agência.');
  if (action === 'orders' && !access.canIssue) fail(403, 'Somente o responsável autorizado pela agência pode confirmar a emissão.');
  let lastOrder;
  if (action === 'orders') {
    if (input.confirmed !== true || input.mode !== access.mode) fail(422, 'Revise o ambiente e confirme expressamente a emissão.');
    lastOrder = await repo.getOrder(agency,tripId,access.mode);
    if (lastOrder && (lastOrder.offerId === input.offerId || lastOrder.status !== 'rejected')) return {order:publicOrder(lastOrder)};
  }
  if (trip.sales?.fulfillment?.emission === 'issued' || /^(cancelad|perdid|recusad|encerrad|finalizad|concluíd|emitid)/i.test(trip.status || '')) {
    fail(409, 'Confira a etapa do atendimento antes de iniciar uma nova operação aérea.');
  }
  async function saveOffer(payload, reviewed) {
    validFare(payload, clock());
    const id = randomUUID();
    await repo.saveOffer({id, agency, trip:tripId, mode:access.mode, expiresAt:payload.fare.expiresAt, payload:{...payload, reviewed}});
    return {id,...payload.fare};
  }
  if (action === 'search') {
    const offers = await client.search(input, now);
    return {mode:access.mode,offers:await Promise.all(offers.map(offer => saveOffer(offer, false)))};
  }
  if (typeof input.offerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.offerId)) fail(422, 'Selecione uma oferta deste atendimento.');
  const saved = await repo.getOffer(agency, input.offerId);
  if (!saved || saved.trip !== tripId || saved.mode !== access.mode) fail(404, 'Oferta não encontrada neste atendimento e ambiente.');
  validFare(saved.payload, now);
  if (action === 'orders' && (!saved.payload.reviewed || saved.payload.fare.amount !== input.amount || saved.payload.fare.currency !== input.currency)) {
    fail(409, 'Atualize e confira a tarifa antes de confirmar a emissão.');
  }
  const current = await client.refresh(saved.payload);
  validFare(current, clock());
  if (action === 'reprice') return {mode:access.mode,offer:await saveOffer(current, true)};
  // Quote expiry may advance on refresh. Changes to the actual terms require another explicit review.
  if (!isDeepStrictEqual({...current.fare, expiresAt:null}, {...saved.payload.fare, expiresAt:null}) || !isDeepStrictEqual(current.passengerIds, saved.payload.passengerIds)) {
    fail(409, 'A tarifa ou o itinerário mudou. Revalide a oferta e confirme as novas condições.');
  }
  const passengers = passengerDetails(input.passengers, current);
  if (lastOrder?.status === 'rejected') {
    const previous = await repo.getOffer(agency, lastOrder.offerId);
    if (previous?.payload.providerId === current.providerId) fail(409, 'A tentativa desta oferta foi encerrada. Faça uma nova busca.');
  }
  const claim = await repo.claimOrder({id:randomUUID(),agency,actor,trip:tripId,offerId:saved.id,mode:access.mode,createdAt:new Date(clock()).toISOString()});
  if (!claim.created) return {order:publicOrder(claim.row)};
  const row = claim.row;
  let receipt;
  try {
    const order = await client.order(row.id,current,passengers);
    receipt = orderReceipt(order,row,current);
  } catch (error) {
    // Once the intent is durable, a lost response must be reconciled using a read only.
    receipt = error.definitive ? {status:'rejected',result:{message:error.message}} : {status:'unknown',result:{}};
  }
  return {order:publicOrder(await repo.finishOrder(agency,row.id,receipt.status,receipt.result))};
}
