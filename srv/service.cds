// srv/service.cds
using { my.projectmanagement as pm } from '../db/schema';

// This defines a service that exposes the entities from our data model.
service TaskService @(requires: 'authenticated-user') { 
  // Expose Projects entity

  entity Projects as projection on pm.Projects{
    *,

    toUsers : Association to many Users on true, // Virtual navigation
    
  };
  
  // Expose Tasks entity
  entity Tasks as projection on pm.Tasks{
    *,
    virtual userCount : Integer} actions {
      // Action to mark as In Progress
      action markAsInProgress() returns Tasks;
      // Action to mark as Completed
      action markAsCompleted() returns Tasks;
  };

  entity TaskAssignments as projection on pm.TaskAssignments {
    *,
    task,
    user
  };

  entity Users as projection on pm.Users;

  entity TaskStatusLog as projection on pm.TaskStatusLog;
}