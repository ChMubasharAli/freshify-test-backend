const express = require('express');
const router = express.Router();
const{createService,createServiceBySuperadmin,getServices,getServiceByLocation,getServicesByOwner,updateService,deleteService,}=require('../controller/ServiceController');
const auth = require('../middleware/Auth');
const roleMiddleware = require('../middleware/Role');

router.post('/create-service', auth, roleMiddleware(["organization_owner","admin"]), createService);
router.post('/create-service-by-superadmin', auth, createServiceBySuperadmin);
router.get('/get-services', auth,roleMiddleware(["superadmin","organization_owner","admin"]), getServices);
router.get('/get-service/:locationId', auth,roleMiddleware(["superadmin","organization_owner","admin"]), getServiceByLocation);
router.get("/get-services-by-owner/:organizationOwnerId", auth, roleMiddleware(["superadmin","organization_owner","admin"]), getServicesByOwner);

router.patch('/update-service/:id', auth, roleMiddleware(["superadmin","organization_owner","admin"]), updateService);
router.delete('/delete-service/:id', auth, roleMiddleware(["superadmin","organization_owner","admin"]), deleteService);

module.exports = router;

  
