import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import {
  activePatchSchema,
  addressSchema,
  contactSchema,
  countryCreateSchema,
  destinationRuleSchema,
  gradeCreateSchema,
  namedActiveSchema,
  partyCreateSchema,
  partyPatchSchema,
  productCreateSchema,
  varietyCreateSchema,
  warehouseCreateSchema,
} from '@mesigo/shared';
import { parseBody } from './errors';
import { Require, type RequestWithUser } from './guards';
import { MastersService } from './masters.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('parties')
export class PartyController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.parties(actor(req).companyId);
  }

  @Get(':id')
  @Require('master.read')
  one(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.masters.party(actor(req).companyId, id);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createParty(actor(req), parseBody(partyCreateSchema, body));
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.updateParty(actor(req), id, parseBody(partyPatchSchema, body));
  }

  @Post(':id/contacts')
  @Require('master.write')
  contact(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.addContact(actor(req), id, parseBody(contactSchema, body));
  }

  @Post(':id/addresses')
  @Require('master.write')
  address(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.addAddress(actor(req), id, parseBody(addressSchema, body));
  }
}

@Controller('products')
export class ProductController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.products(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createProduct(actor(req), parseBody(productCreateSchema, body));
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'product', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('grades')
export class GradeController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.grades(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createGrade(actor(req), parseBody(gradeCreateSchema, body));
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'grade', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('varieties')
export class VarietyController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.varieties(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createVariety(actor(req), parseBody(varietyCreateSchema, body));
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'variety', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('units')
export class UnitController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.units(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createUnit(actor(req), parseBody(namedActiveSchema, body).name);
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'unit', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('packs')
export class PackController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.packs(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createPack(actor(req), parseBody(namedActiveSchema, body).name);
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'pack', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('warehouses')
export class WarehouseController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.warehouses(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createWarehouse(actor(req), parseBody(warehouseCreateSchema, body));
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'warehouse', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('payment-terms')
export class PaymentTermController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list() {
    return this.masters.terms();
  }
}

@Controller('incoterms')
export class IncotermController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list() {
    return this.masters.incoterms();
  }
}

@Controller('countries')
export class CountryController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list() {
    return this.masters.countries();
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createCountry(actor(req), parseBody(countryCreateSchema, body));
  }

  @Patch(':id')
  @Require('master.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.masters.setActive(actor(req), 'country', id, parseBody(activePatchSchema, body).active);
  }
}

@Controller('destination-rules')
export class DestinationRuleController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  list(@Req() req: RequestWithUser) {
    return this.masters.rules(actor(req).companyId);
  }

  @Post()
  @Require('master.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.masters.createRule(actor(req), parseBody(destinationRuleSchema, body));
  }
}

@Controller('search')
export class SearchController {
  constructor(@Inject(MastersService) private readonly masters: MastersService) {}

  @Get()
  @Require('master.read')
  search(@Req() req: RequestWithUser, @Query('q') q = '') {
    return this.masters.search(actor(req).companyId, q);
  }
}
